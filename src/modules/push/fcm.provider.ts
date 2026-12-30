import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Messaging, MulticastMessage } from 'firebase-admin/messaging';
import type { PushProvider, PushSendResult } from './push-provider.js';

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

const EMPTY: PushSendResult = {
  successCount: 0,
  failureCount: 0,
  invalidTokens: [],
};

/**
 * FCM（Firebase Cloud Messaging）：港澳/海外 Android + iOS（iOS 底层走 APNs）。
 * `FCM_ENABLED=false` 时禁用；`FCM_DRY_RUN=true` 只打日志。
 */
export class FcmProvider implements PushProvider {
  readonly name = 'fcm' as const;
  private readonly logger = new Logger('Push:FCM');
  readonly enabled: boolean;
  readonly dryRun: boolean;
  private messaging: Messaging | null = null;

  constructor(private readonly config: ConfigService) {
    this.enabled = config.get<boolean>('FCM_ENABLED') ?? false;
    this.dryRun = config.get<boolean>('FCM_DRY_RUN') ?? false;
  }

  async init(): Promise<void> {
    if (!this.enabled) {
      this.logger.log('FCM disabled (FCM_ENABLED=false)');
      return;
    }

    if (this.dryRun) {
      this.logger.log('FCM dry-run：只记录 payload，不真正发送');
      return;
    }

    const projectId = this.config.get<string>('FCM_PROJECT_ID');
    const clientEmail = this.config.get<string>('FCM_CLIENT_EMAIL');
    const privateKey = this.config.get<string>('FCM_PRIVATE_KEY');

    if (!projectId || !clientEmail || !privateKey) {
      this.logger.warn(
        'FCM 凭据不完整（FCM_PROJECT_ID / FCM_CLIENT_EMAIL / FCM_PRIVATE_KEY），跳过初始化',
      );
      return;
    }

    try {
      const { initializeApp, cert } = await import('firebase-admin/app');
      const { getMessaging } = await import('firebase-admin/messaging');

      const app = initializeApp(
        {
          credential: cert({
            projectId,
            clientEmail,
            privateKey: privateKey.replace(/\\n/g, '\n'),
          }),
        },
        'seito-push',
      );
      this.messaging = getMessaging(app);
      this.logger.log(`FCM 已初始化（project=${projectId}）`);
    } catch (error) {
      this.logger.error(
        `FCM 初始化失败：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async send(
    tokens: string[],
    data: Record<string, string>,
  ): Promise<PushSendResult> {
    if (!this.enabled || tokens.length === 0) {
      return EMPTY;
    }

    if (this.dryRun || !this.messaging) {
      this.logger.log(
        `[FCM dry-run] ${tokens.length} token(s) ${JSON.stringify(data)}`,
      );
      return EMPTY;
    }

    try {
      const response = await this.sendWithTimeout({
        tokens,
        data,
        android: { priority: 'high' },
        apns: {
          headers: {
            'apns-push-type': 'background',
            'apns-priority': '5',
          },
          payload: { aps: { 'content-available': 1 } },
        },
      });

      const invalidTokens: string[] = [];

      response.responses.forEach((result, index) => {
        if (
          !result.success &&
          result.error &&
          INVALID_TOKEN_CODES.has(result.error.code)
        ) {
          const token = tokens[index];

          if (token) {
            invalidTokens.push(token);
          }
        }
      });

      return {
        successCount: response.successCount,
        failureCount: response.failureCount,
        invalidTokens,
      };
    } catch (error) {
      this.logger.error(
        `FCM 发送失败：${error instanceof Error ? error.message : String(error)}`,
      );
      return {
        successCount: 0,
        failureCount: tokens.length,
        invalidTokens: [],
      };
    }
  }

  /** 发送超时保护：代理不可用时避免请求长时间挂住 */
  private async sendWithTimeout(
    message: MulticastMessage,
  ): Promise<Awaited<ReturnType<Messaging['sendEachForMulticast']>>> {
    if (!this.messaging) {
      throw new Error('FCM not initialized');
    }

    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('FCM send timeout (15s)')), 15_000);
    });

    return Promise.race([
      this.messaging.sendEachForMulticast(message),
      timeout,
    ]);
  }
}
