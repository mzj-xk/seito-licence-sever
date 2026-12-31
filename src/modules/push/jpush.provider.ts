import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PushProvider, PushSendResult } from './push-provider.js';

const JPUSH_ENDPOINT = 'https://api.jpush.cn/v3/push';
const TIMEOUT_MS = 15_000;

/** 通知栏通用文案（服务端写死；App 打开后以 extras 为准） */
const ALERTS: Record<string, string> = {
  'job.created': '您有新的工单',
  'job.updated': '工单已更新',
  'job.reassigned': '工单已转派',
  'job.deleted': '工单已取消',
  'push.test': '测试推送',
};

const EMPTY: PushSendResult = {
  successCount: 0,
  failureCount: 0,
  invalidTokens: [],
};

interface JpushErrorBody {
  error?: { code?: number; message?: string };
}

/**
 * 极光推送（JPush）：大陆 Android（可接厂商通道）+ iOS（走 APNs，港澳/大陆通用）。
 *
 * - `JPUSH_ENABLED=false` 时禁用；`JPUSH_DRY_RUN=true` 只打日志
 * - 业务数据放在 `extras`（结构化字段，App 本地化文案），不写死展示文案
 * - iOS 用 `content-available: 1` 做静默唤醒；`JPUSH_ALERT` 可配兜底 alert（默认空）
 */
export class JpushProvider implements PushProvider {
  readonly name = 'jpush' as const;
  private readonly logger = new Logger('Push:JPush');
  readonly enabled: boolean;
  readonly dryRun: boolean;
  private readonly appKey: string;
  private readonly masterSecret: string;
  private readonly apnsProduction: boolean;
  private readonly alert: string;

  constructor(config: ConfigService) {
    this.enabled = config.get<boolean>('JPUSH_ENABLED') ?? false;
    this.dryRun = config.get<boolean>('JPUSH_DRY_RUN') ?? false;
    this.appKey = config.get<string>('JPUSH_APP_KEY')?.trim() ?? '';
    this.masterSecret = config.get<string>('JPUSH_MASTER_SECRET')?.trim() ?? '';
    this.apnsProduction = config.get<boolean>('JPUSH_APNS_PRODUCTION') ?? true;
    this.alert = config.get<string>('JPUSH_ALERT') ?? '';
  }

  async init(): Promise<void> {
    if (!this.enabled) {
      this.logger.log('JPush disabled (JPUSH_ENABLED=false)');
      return;
    }

    if (this.dryRun) {
      this.logger.log('JPush dry-run：只记录 payload，不真正发送');
      return;
    }

    if (!this.appKey || !this.masterSecret) {
      this.logger.warn(
        'JPush 凭据不完整（JPUSH_APP_KEY / JPUSH_MASTER_SECRET），跳过初始化',
      );
      return;
    }

    this.logger.log(
      `JPush 已初始化（appKey=${this.appKey.slice(0, 6)}…，APNs=${
        this.apnsProduction ? 'production' : 'development'
      }）`,
    );
  }

  async send(
    tokens: string[],
    data: Record<string, string>,
  ): Promise<PushSendResult> {
    if (!this.enabled || tokens.length === 0) {
      return EMPTY;
    }

    const body = this.buildBody(tokens, data);

    if (this.dryRun || !this.appKey || !this.masterSecret) {
      this.logger.log(
        `[JPush dry-run] ${tokens.length} 台 ${JSON.stringify(data)}`,
      );
      return EMPTY;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch(JPUSH_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(
            `${this.appKey}:${this.masterSecret}`,
          ).toString('base64')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const text = await response.text();

      if (!response.ok) {
        const parsed = safeJson(text) as JpushErrorBody | null;
        const code = parsed?.error?.code;

        this.logger.error(
          `极光推送失败 HTTP ${response.status} code=${code ?? '-'} ${
            parsed?.error?.message ?? text.slice(0, 200)
          }`,
        );

        // 1011 = 找不到有效目标（registration_id 失效）：删除这些 token
        return {
          successCount: 0,
          failureCount: tokens.length,
          invalidTokens: code === 1011 ? tokens : [],
        };
      }

      this.logger.log(
        `极光推送成功 ${tokens.length} 台（${text.slice(0, 120)}）`,
      );

      return {
        successCount: tokens.length,
        failureCount: 0,
        invalidTokens: [],
      };
    } catch (error) {
      this.logger.error(
        `极光推送请求失败：${error instanceof Error ? error.message : String(error)}`,
      );
      return {
        successCount: 0,
        failureCount: tokens.length,
        invalidTokens: [],
      };
    } finally {
      clearTimeout(timer);
    }
  }

  /** JPush v3 push 请求体：结构化数据放 extras，alert 按事件类型给通用文案 */
  private buildBody(
    tokens: string[],
    data: Record<string, string>,
  ): Record<string, unknown> {
    const alert = ALERTS[data.type] ?? this.alert;

    return {
      platform: 'android,ios',
      audience: { registration_id: tokens },
      notification: {
        android: {
          alert,
          extras: data,
          priority: 2,
          // 使用 App 创建的高重要性渠道（Importance.max），否则 JPush 用默认渠道
          channel_id: 'seito_push',
        },
        ios: {
          alert,
          extras: data,
          sound: '',
          'content-available': 1,
        },
      },
      message: {
        msg_content: '',
        extras: data,
      },
      options: {
        apns_production: this.apnsProduction,
        time_to_live: 86_400,
      },
    };
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
