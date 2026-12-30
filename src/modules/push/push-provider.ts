export type PushProviderName = 'fcm' | 'jpush';

export interface PushSendResult {
  successCount: number;
  failureCount: number;
  /** 需要从 li_app_device_token 删除的失效 token */
  invalidTokens: string[];
}

/**
 * 推送渠道抽象：FCM（港澳/海外）与极光（大陆）实现同一接口，
 * `PushService` 按设备上报的 provider 路由，互不影响。
 */
export interface PushProvider {
  readonly name: PushProviderName;
  /** 配置开关（FCM_ENABLED / JPUSH_ENABLED） */
  readonly enabled: boolean;
  /** 只打日志不真正发送（联调用） */
  readonly dryRun: boolean;
  init(): Promise<void>;
  send(tokens: string[], data: Record<string, string>): Promise<PushSendResult>;
}
