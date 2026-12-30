import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { DevicesService } from '../devices/devices.service.js';
import type { DeviceRow } from '../devices/devices.service.js';
import { FcmProvider } from './fcm.provider.js';
import { JpushProvider } from './jpush.provider.js';
import type { PushProvider, PushProviderName } from './push-provider.js';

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

/** 推送 data 只放结构化字段，文案由 App 本地化 */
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
  /** 按渠道拆分的结果（fcm / jpush） */
  providers?: Record<
    string,
    { tokens: number; successCount: number; failureCount: number }
  >;
}

/**
 * 推送编排：按设备上报的 `provider` 路由到 FCM / 极光。
 * 两个渠道可同时启用（港澳用 FCM、大陆用极光），也可只启用一个。
 */
@Injectable()
export class PushService implements OnModuleInit {
  private readonly logger = new Logger(PushService.name);
  private readonly providers: PushProvider[];
  private readonly defaultProvider: PushProviderName;

  constructor(
    config: ConfigService,
    private readonly devices: DevicesService,
  ) {
    this.providers = [new FcmProvider(config), new JpushProvider(config)];
    this.defaultProvider =
      config.get<PushProviderName>('PUSH_DEFAULT_PROVIDER') ?? 'jpush';
  }

  async onModuleInit(): Promise<void> {
    for (const provider of this.providers) {
      await provider.init();
    }
  }

  private get activeProviders(): PushProvider[] {
    return this.providers.filter((provider) => provider.enabled);
  }

  private get dryRun(): boolean {
    const active = this.activeProviders;

    return active.length > 0 && active.every((provider) => provider.dryRun);
  }

  /** 按工号查设备并推送；无 token 或没有启用的渠道时直接返回 */
  async sendJobEvent(event: JobPushEvent, staffCodes: string[]): Promise<void> {
    if (this.activeProviders.length === 0) {
      return;
    }

    const devices = await this.devices.devicesOf(staffCodes);

    if (devices.length === 0) {
      return;
    }

    const data = buildPushData(event);

    await this.dispatch(devices, data, `${event.type} ${event.subject}`);
  }

  /**
   * ⚠️ 仅供测试使用：给指定 token 或当前工号的所有设备发一条测试推送。
   * 只由 `POST /api/push/test`（Web 调试端）调用，不参与正式工单事件推送。
   */
  async sendTest(
    staffCode: string,
    token?: string,
    providerName?: PushProviderName,
  ): Promise<PushTestResult> {
    const active = this.activeProviders;

    if (active.length === 0) {
      return {
        enabled: false,
        dryRun: false,
        tokens: 0,
        successCount: 0,
        failureCount: 0,
        reason: 'disabled',
      };
    }

    const devices: DeviceRow[] = token
      ? [{ token, provider: providerName ?? this.defaultProvider }]
      : await this.devices.devicesOf([staffCode]);

    if (devices.length === 0) {
      return {
        enabled: true,
        dryRun: this.dryRun,
        tokens: 0,
        successCount: 0,
        failureCount: 0,
        reason: 'no-token',
      };
    }

    const data = {
      eventId: randomUUID(),
      type: 'push.test',
      jobId: 'TEST',
      jobNo: 'TEST',
      assigneeId: staffCode,
      category: '',
    };

    const result = await this.dispatch(devices, data, 'push.test');

    return {
      enabled: true,
      dryRun: this.dryRun,
      tokens: devices.length,
      successCount: result.successCount,
      failureCount: result.failureCount,
      providers: result.providers,
    };
  }

  /** 按 provider 分组发送，删除失效 token，记录每个渠道的结果 */
  private async dispatch(
    devices: DeviceRow[],
    data: Record<string, string>,
    label: string,
  ): Promise<{
    successCount: number;
    failureCount: number;
    providers: Record<
      string,
      { tokens: number; successCount: number; failureCount: number }
    >;
  }> {
    const groups = new Map<string, string[]>();

    for (const device of devices) {
      const name = device.provider || this.defaultProvider;
      const tokens = groups.get(name) ?? [];

      tokens.push(device.token);
      groups.set(name, tokens);
    }

    let successCount = 0;
    let failureCount = 0;
    const providers: Record<
      string,
      { tokens: number; successCount: number; failureCount: number }
    > = {};

    for (const [name, tokens] of groups) {
      const provider = this.providers.find((item) => item.name === name);

      if (!provider?.enabled) {
        this.logger.log(`push.${name} 未启用，跳过 ${tokens.length} 台`);
        continue;
      }

      const result = await provider.send(tokens, data);

      for (const token of result.invalidTokens) {
        await this.devices.remove(token);
        this.logger.warn(`已删除失效的 ${name} token`);
      }

      providers[name] = {
        tokens: tokens.length,
        successCount: result.successCount,
        failureCount: result.failureCount,
      };
      successCount += result.successCount;
      failureCount += result.failureCount;

      this.logger.log(
        `push.${name} ${label}：成功 ${result.successCount}，失败 ${result.failureCount}`,
      );
    }

    return { successCount, failureCount, providers };
  }
}
