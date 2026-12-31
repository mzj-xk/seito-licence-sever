import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service.js';

export type DevicePlatform = 'android' | 'ios' | 'web';
export type PushProviderName = 'fcm' | 'jpush';

/** 设备推送 token（provider 决定用 FCM 还是极光发送） */
export interface DeviceRow {
  token: string;
  provider: string;
}

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /**
   * 上报推送 token：一个工号只保留一个有效 token（单设备登录），
   * 同一 token 重新上报时刷新归属与平台。
   */
  async register(
    token: string,
    staffCode: string,
    platform: DevicePlatform,
    provider?: PushProviderName,
  ): Promise<void> {
    const pushProvider =
      provider ??
      this.config.get<PushProviderName>('PUSH_DEFAULT_PROVIDER') ??
      'fcm';

    await this.prisma.$transaction([
      this.prisma.appDeviceToken.deleteMany({
        where: { staffCode, NOT: { token } },
      }),
      this.prisma.appDeviceToken.upsert({
        where: { token },
        create: { token, staffCode, platform, provider: pushProvider },
        update: { staffCode, platform, provider: pushProvider },
      }),
    ]);
  }

  /**
   * 删除推送 token（内部用：推送返回失效 token 时清理）。
   * 对外 DELETE 接口暂不暴露给 App；登录/登出/会话过期由后端自动清理。
   */
  async remove(token: string): Promise<void> {
    await this.prisma.appDeviceToken.deleteMany({ where: { token } });
  }

  /** 设备 token + 渠道（推送按 provider 分组发送） */
  async devicesOf(staffCodes: string[]): Promise<DeviceRow[]> {
    const codes = [...new Set(staffCodes.filter(Boolean))];

    if (codes.length === 0) {
      return [];
    }

    const rows = await this.prisma.appDeviceToken.findMany({
      where: { staffCode: { in: codes } },
      select: { token: true, provider: true },
    });

    return rows.map((row) => ({ token: row.token, provider: row.provider }));
  }

  async tokensOf(staffCodes: string[]): Promise<string[]> {
    const codes = [...new Set(staffCodes.filter(Boolean))];

    if (codes.length === 0) {
      return [];
    }

    const rows = await this.prisma.appDeviceToken.findMany({
      where: { staffCode: { in: codes } },
      select: { token: true },
    });

    return rows.map((row) => row.token);
  }
}
