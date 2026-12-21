import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export type DevicePlatform = 'android' | 'ios' | 'web';

@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 上报推送 token：一个工号只保留一个有效 token（单设备登录），
   * 同一 token 重新上报时刷新归属与平台。
   */
  async register(
    token: string,
    staffCode: string,
    platform: DevicePlatform,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.appDeviceToken.deleteMany({
        where: { staffCode, NOT: { token } },
      }),
      this.prisma.appDeviceToken.upsert({
        where: { token },
        create: { token, staffCode, platform },
        update: { staffCode, platform },
      }),
    ]);
  }

  async remove(token: string): Promise<void> {
    await this.prisma.appDeviceToken.deleteMany({ where: { token } });
  }

  async removeByStaff(staffCode: string): Promise<void> {
    await this.prisma.appDeviceToken.deleteMany({ where: { staffCode } });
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
