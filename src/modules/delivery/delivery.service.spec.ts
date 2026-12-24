import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { ServiceRecordNotFoundException } from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { DeliveryService } from './delivery.service.js';

function createService(
  options: {
    srExists?: boolean;
    ttlDays?: number;
    publicBaseUrl?: string;
  } = {},
) {
  const srExists = options.srExists ?? true;
  const prisma = {
    $queryRaw: vi
      .fn()
      .mockResolvedValue(srExists ? [{ sr_number: 'SR240233' }] : []),
    appSrDeliveryToken: {
      create: vi.fn().mockResolvedValue({}),
    },
  };
  const config = {
    get: vi.fn((name: string) => {
      if (name === 'DELIVERY_TOKEN_TTL_DAYS') return options.ttlDays ?? 7;
      if (name === 'PUBLIC_BASE_URL') return options.publicBaseUrl;
      return undefined;
    }),
  };

  return {
    service: new DeliveryService(
      prisma as unknown as PrismaService,
      config as unknown as ConfigService,
    ),
    prisma,
  };
}

describe('DeliveryService', () => {
  it('为存在的 SR 生成令牌并写入数据库', async () => {
    const { service, prisma } = createService();
    const before = Date.now();

    const result = await service.createToken(
      'SR240233',
      '0001234',
      'http://192.168.6.106:3000',
    );

    // 32 字节 base64url = 43 字符
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.downloadUrl).toBe(
      `http://192.168.6.106:3000/api/d/${result.token}`,
    );

    const expires = new Date(result.expiresAt).getTime();
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    expect(expires).toBeGreaterThanOrEqual(before + sevenDays - 1000);
    expect(expires).toBeLessThanOrEqual(Date.now() + sevenDays + 1000);

    expect(prisma.appSrDeliveryToken.create).toHaveBeenCalledWith({
      data: {
        token: result.token,
        srNo: 'SR240233',
        createdBy: '0001234',
        expiresAt: new Date(result.expiresAt),
      },
    });
  });

  it('SR 不存在时抛 404 + 404102', async () => {
    const { service } = createService({ srExists: false });

    await expect(
      service.createToken('SR999999', '0001234', 'http://localhost:3000'),
    ).rejects.toBeInstanceOf(ServiceRecordNotFoundException);
  });

  it('PUBLIC_BASE_URL 优先于请求 Origin，TTL 可配', async () => {
    const { service } = createService({
      ttlDays: 1,
      publicBaseUrl: 'https://licence.example.com/',
    });

    const result = await service.createToken(
      'SR240233',
      '0001234',
      'http://localhost:3000',
    );

    expect(result.downloadUrl).toBe(
      `https://licence.example.com/api/d/${result.token}`,
    );
    const days = (new Date(result.expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(0.9);
    expect(days).toBeLessThanOrEqual(1);
  });
});
