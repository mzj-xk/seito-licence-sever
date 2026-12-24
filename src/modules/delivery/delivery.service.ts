import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ServiceRecordNotFoundException } from '../../common/http/business.exception.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface DeliveryToken {
  /** 32 字节随机串（base64url），App 用它拼下载链接并渲染二维码 */
  token: string;
  /** 客户扫码打开的下载地址（JPG 下载端点随 record.submit 落地） */
  downloadUrl: string;
  /** ISO-8601，默认 7 天后失效 */
  expiresAt: string;
}

/**
 * SR 交付令牌：客户扫码下载电子维修单。
 * 二维码内容 = downloadUrl（不可用 SR 号，防枚举）；重新生成不作废旧令牌，
 * 旧令牌到期自然失效。
 */
@Injectable()
export class DeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async createToken(
    srNo: string,
    staffId: string,
    requestOrigin: string,
  ): Promise<DeliveryToken> {
    const number = srNo.trim();

    const rows = await this.prisma.$queryRaw<{ sr_number: string }[]>(
      Prisma.sql`
        SELECT btrim(sr_number) AS sr_number FROM li_service_record
        WHERE btrim(sr_number) = ${number}
        LIMIT 1
      `,
    );

    if (!rows[0]) {
      throw new ServiceRecordNotFoundException(number);
    }

    const token = randomBytes(32).toString('base64url');
    const ttlDays = this.config.get<number>('DELIVERY_TOKEN_TTL_DAYS') ?? 7;
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    await this.prisma.appSrDeliveryToken.create({
      data: { token, srNo: number, createdBy: staffId, expiresAt },
    });

    const base = (
      this.config.get<string>('PUBLIC_BASE_URL') ?? requestOrigin
    ).replace(/\/+$/, '');

    return {
      token,
      downloadUrl: `${base}/api/d/${token}`,
      expiresAt: expiresAt.toISOString(),
    };
  }
}
