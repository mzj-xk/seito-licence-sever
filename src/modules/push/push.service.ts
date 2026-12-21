import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { Messaging, MulticastMessage } from 'firebase-admin/messaging';
import { DevicesService } from '../devices/devices.service.js';

/** 推送给 App 的工单事件（与 WS 事件同源，复用同一个 id） */
export interface JobPushEvent {
  id: string;
  type: string;
  subject: string;
  data: {
    jobId: string;
    jobNo: string;
    assigneeId: string;
    category: string | null;
    fromAssigneeId?: string | null;
    toAssigneeId?: string | null;
  };
}

/** FCM data 只放结构化字段，文案由 App 本地化 */
export function buildPushData(event: JobPushEvent): Record<string, string> {
  const data: Record<string, string> = {
    eventId: event.id,
    type: event.type,
    jobId: event.data.jobId,
    jobNo: event.data.jobNo,
    assigneeId: event.data.assigneeId,
    category: event.data.category ?? '',
  };

  if (event.data.fromAssigneeId) {
    data.fromAssigneeId = event.data.fromAssigneeId;
  }

  if (event.data.toAssigneeId) {
    data.toAssigneeId = event.data.toAssigneeId;
  }

  return data;
}

export interface PushTestResult {
  enabled: boolean;
  dryRun: boolean;
  tokens: number;
  successCount: number;
  failureCount: number;
  reason?: 'disabled' | 'no-token';
}

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

/**
 * FCM 推送（后台唤醒）。默认关闭；`FCM_ENABLED=true` 且提供 service account 才真正发送。
 * `FCM_DRY_RUN=true` 时只打日志，用于没有凭据时联调。
 */
@Injectable()
export class PushService implements OnModuleInit {
  private readonly logger = new Logger(PushService.name);
  private readonly enabled: boolean;
  private readonly dryRun: boolean;
  private messaging: Messaging | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly devices: DevicesService,
  ) {
    this.enabled = config.get<boolean>('FCM_ENABLED') ?? false;
    this.dryRun = config.get<boolean>('FCM_DRY_RUN') ?? false;
  }

  async onModuleInit(): Promise<void> {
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

  /** 按工号查设备 token 并推送；无 token 或未启用时直接返回 */
  async sendJobEvent(event: JobPushEvent, staffCodes: string[]): Promise<void> {
    if (!this.enabled) {
      return;
    }

    const tokens = await this.devices.tokensOf(staffCodes);

    if (tokens.length === 0) {
      return;
    }

    const data = buildPushData(event);

    if (this.dryRun || !this.messaging) {
      this.logger.log(
        `[FCM dry-run] ${tokens.length} token(s) ${JSON.stringify(data)}`,
      );
      return;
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

      await this.cleanupInvalid(tokens, response.responses);
      this.logger.log(
        `FCM ${event.type} ${event.subject}：成功 ${response.successCount}，失败 ${response.failureCount}`,
      );
    } catch (error) {
      this.logger.error(
        `FCM 发送失败：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * ⚠️ 仅供测试使用：给指定 token 或当前工号的所有 token 发一条测试推送。
   * 只由 `POST /api/push/test`（Web 调试端）调用，不参与正式工单事件推送。
   */
  async sendTest(staffCode: string, token?: string): Promise<PushTestResult> {
    const empty: PushTestResult = {
      enabled: this.enabled,
      dryRun: this.dryRun,
      tokens: 0,
      successCount: 0,
      failureCount: 0,
    };

    if (!this.enabled) {
      return { ...empty, reason: 'disabled' };
    }

    const tokens = token ? [token] : await this.devices.tokensOf([staffCode]);

    if (tokens.length === 0) {
      return { ...empty, reason: 'no-token' };
    }

    const data = {
      eventId: randomUUID(),
      type: 'push.test',
      jobId: 'TEST',
      jobNo: 'TEST',
      assigneeId: staffCode,
      category: '',
    };

    if (this.dryRun || !this.messaging) {
      this.logger.log(
        `[FCM dry-run] test ${tokens.length} token(s) ${JSON.stringify(data)}`,
      );
      return { ...empty, tokens: tokens.length };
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

      await this.cleanupInvalid(tokens, response.responses);

      return {
        enabled: true,
        dryRun: false,
        tokens: tokens.length,
        successCount: response.successCount,
        failureCount: response.failureCount,
      };
    } catch (error) {
      this.logger.error(
        `FCM 测试推送失败：${error instanceof Error ? error.message : String(error)}`,
      );
      return { ...empty, tokens: tokens.length };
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

  private async cleanupInvalid(
    tokens: string[],
    responses: { success: boolean; error?: { code: string } }[],
  ): Promise<void> {
    await Promise.all(
      responses.map(async (result, index) => {
        if (result.success || !result.error) {
          return;
        }

        if (INVALID_TOKEN_CODES.has(result.error.code)) {
          const token = tokens[index];
          if (token) {
            await this.devices.remove(token);
            this.logger.warn(`已删除失效的 FCM token（${result.error.code}）`);
          }
        }
      }),
    );
  }
}
