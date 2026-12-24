import { randomBytes } from 'node:crypto';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BusinessException,
  ServiceRecordNotFoundException,
} from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface DeliveryToken {
  /** 32 字节随机串（base64url），App 用它拼下载链接并渲染二维码 */
  token: string;
  /** 客户扫码打开的下载地址（GET /api/d/<token>） */
  downloadUrl: string;
  /** ISO-8601，默认 7 天后失效 */
  expiresAt: string;
}

/**
 * SR 交付：客户扫码下载电子工单 JPG。
 *
 * - 令牌：每次生成都是新 token，旧令牌不作废（到期自然失效）
 * - 文档：一张 SR 一份 JPG（`li_app_sr_document`），文件存私有目录，
 *   只能经令牌下载；JPG 是派生数据，丢失后可重新渲染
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

    const document = await this.prisma.appSrDocument.findUnique({
      where: { srNo: number },
    });

    if (!document) {
      throw new BusinessException(
        409,
        ErrorCode.CONFLICT,
        'Electronic document has not been generated yet',
      );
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

  /**
   * SR → 电子工单文件路径（Web 交付测试页预览用，需登录）。
   * 404 SR 不存在 / 409 文档未生成或文件丢失
   */
  async resolveDocument(
    srNo: string,
  ): Promise<{ filePath: string; srNo: string }> {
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

    const document = await this.prisma.appSrDocument.findUnique({
      where: { srNo: number },
    });

    if (!document) {
      throw new BusinessException(
        409,
        ErrorCode.CONFLICT,
        'Electronic document has not been generated yet',
      );
    }

    const filePath = join(this.documentDir(), document.imageUrl);

    try {
      await access(filePath);
    } catch {
      throw new BusinessException(
        409,
        ErrorCode.CONFLICT,
        'Electronic document file is missing',
      );
    }

    return { filePath, srNo: number };
  }

  /**
   * 令牌 → 电子工单文件路径。首次成功下载写 `usedAt`。
   * 404 令牌不存在 / 410 过期或作废 / 409 文档缺失（渲染器未就绪或文件丢失）
   */
  async resolveDownload(
    token: string,
  ): Promise<{ filePath: string; srNo: string }> {
    const row = await this.prisma.appSrDeliveryToken.findUnique({
      where: { token },
    });

    if (!row) {
      throw new BusinessException(
        404,
        ErrorCode.NOT_FOUND,
        'Delivery link not found',
      );
    }

    if (row.revokedAt || row.expiresAt.getTime() <= Date.now()) {
      throw new BusinessException(
        410,
        ErrorCode.DELIVERY_LINK_EXPIRED,
        'Delivery link expired',
      );
    }

    const srNo = row.srNo.trim();
    const document = await this.prisma.appSrDocument.findUnique({
      where: { srNo },
    });

    if (!document) {
      throw new BusinessException(
        409,
        ErrorCode.CONFLICT,
        'Electronic document has not been generated yet',
      );
    }

    const filePath = join(this.documentDir(), document.imageUrl);

    try {
      await access(filePath);
    } catch {
      throw new BusinessException(
        409,
        ErrorCode.CONFLICT,
        'Electronic document file is missing',
      );
    }

    if (!row.usedAt) {
      await this.prisma.appSrDeliveryToken.update({
        where: { token },
        data: { usedAt: new Date() },
      });
    }

    return { filePath, srNo };
  }

  private documentDir(): string {
    return (
      this.config.get<string>('SR_DOCUMENT_DIR') ??
      join(process.cwd(), 'private', 'sr-docs')
    );
  }
}
