import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BusinessException } from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { DeliveryService } from './delivery.service.js';

interface Options {
  srExists?: boolean;
  document?: { srNo: string; imageUrl: string } | null;
  tokenRow?: {
    token: string;
    srNo: string;
    expiresAt: Date;
    revokedAt: Date | null;
    usedAt: Date | null;
  } | null;
  ttlDays?: number;
  publicBaseUrl?: string;
  docDir?: string;
}

function createService(options: Options = {}) {
  const prisma = {
    $queryRaw: vi
      .fn()
      .mockResolvedValue(
        options.srExists === false ? [] : [{ sr_number: 'SR240233' }],
      ),
    appSrDocument: {
      findUnique: vi.fn().mockResolvedValue(options.document ?? null),
    },
    appSrDeliveryToken: {
      create: vi.fn().mockResolvedValue({}),
      findUnique: vi.fn().mockResolvedValue(options.tokenRow ?? null),
      update: vi.fn().mockResolvedValue({}),
    },
  };
  const config = {
    get: vi.fn((name: string) => {
      if (name === 'DELIVERY_TOKEN_TTL_DAYS') return options.ttlDays ?? 7;
      if (name === 'PUBLIC_BASE_URL') return options.publicBaseUrl;
      if (name === 'SR_DOCUMENT_DIR') return options.docDir;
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

const DOCUMENT = { srNo: 'SR240233', imageUrl: 'abc.jpg' };

function tokenRow(
  overrides: Partial<{
    expiresAt: Date;
    revokedAt: Date | null;
    usedAt: Date | null;
  }> = {},
) {
  return {
    token: 'tk',
    srNo: 'SR240233',
    expiresAt: new Date(Date.now() + 86_400_000),
    revokedAt: null,
    usedAt: null,
    ...overrides,
  };
}

describe('DeliveryService', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'seito-sr-docs-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  describe('createToken', () => {
    it('文档存在时生成令牌并写库（不含 imageUrl）', async () => {
      const { service, prisma } = createService({ document: DOCUMENT });
      const before = Date.now();

      const result = await service.createToken(
        'SR240233',
        '0001234',
        'http://192.168.6.106:3000',
      );

      expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(result.downloadUrl).toBe(
        `http://192.168.6.106:3000/api/d/${result.token}`,
      );

      const sevenDays = 7 * 24 * 60 * 60 * 1000;
      const expires = new Date(result.expiresAt).getTime();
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
      ).rejects.toMatchObject({ code: 404102 });
    });

    it('电子工单未生成时抛 409 + 409000', async () => {
      const { service } = createService({ document: null });

      await expect(
        service.createToken('SR240233', '0001234', 'http://localhost:3000'),
      ).rejects.toMatchObject({ code: 409000 });
    });

    it('PUBLIC_BASE_URL 优先于请求 Origin，TTL 可配', async () => {
      const { service } = createService({
        document: DOCUMENT,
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
      const days =
        (new Date(result.expiresAt).getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(0.9);
      expect(days).toBeLessThanOrEqual(1);
    });
  });

  describe('resolveDocument', () => {
    it('SR 不存在 → 404 + 404102', async () => {
      const { service } = createService({ srExists: false });

      await expect(service.resolveDocument('SR999999')).rejects.toMatchObject({
        code: 404102,
      });
    });

    it('文档未生成 → 409 + 409000', async () => {
      const { service } = createService({ document: null });

      await expect(service.resolveDocument('SR240233')).rejects.toMatchObject({
        code: 409000,
      });
    });

    it('文件丢失 → 409 + 409000', async () => {
      const { service } = createService({ document: DOCUMENT, docDir: dir });

      await expect(service.resolveDocument('SR240233')).rejects.toMatchObject({
        code: 409000,
      });
    });

    it('文件存在时返回路径', async () => {
      await writeFile(join(dir, 'abc.jpg'), Buffer.from([0xff, 0xd8]));
      const { service } = createService({ document: DOCUMENT, docDir: dir });

      await expect(service.resolveDocument('SR240233')).resolves.toEqual({
        filePath: join(dir, 'abc.jpg'),
        srNo: 'SR240233',
      });
    });
  });

  describe('resolveDownload', () => {
    it('令牌不存在 → 404', async () => {
      const { service } = createService({ tokenRow: null });

      await expect(service.resolveDownload('nope')).rejects.toMatchObject({
        code: 404000,
      });
    });

    it('已过期 → 410 + 410100', async () => {
      const { service } = createService({
        tokenRow: tokenRow({ expiresAt: new Date(Date.now() - 1000) }),
      });

      await expect(service.resolveDownload('tk')).rejects.toMatchObject({
        code: 410100,
      });
    });

    it('已作废 → 410 + 410100', async () => {
      const { service } = createService({
        tokenRow: tokenRow({ revokedAt: new Date() }),
      });

      await expect(service.resolveDownload('tk')).rejects.toBeInstanceOf(
        BusinessException,
      );
    });

    it('文档记录缺失 → 409', async () => {
      const { service } = createService({
        tokenRow: tokenRow(),
        document: null,
      });

      await expect(service.resolveDownload('tk')).rejects.toMatchObject({
        code: 409000,
      });
    });

    it('文件存在时返回路径，并记录首次下载时间', async () => {
      await writeFile(join(dir, 'abc.jpg'), Buffer.from([0xff, 0xd8]));
      const { service, prisma } = createService({
        tokenRow: tokenRow(),
        document: DOCUMENT,
        docDir: dir,
      });

      const result = await service.resolveDownload('tk');

      expect(result).toEqual({
        filePath: join(dir, 'abc.jpg'),
        srNo: 'SR240233',
      });
      expect(prisma.appSrDeliveryToken.update).toHaveBeenCalledTimes(1);
    });

    it('文件丢失 → 409', async () => {
      const { service } = createService({
        tokenRow: tokenRow(),
        document: DOCUMENT,
        docDir: dir,
      });

      await expect(service.resolveDownload('tk')).rejects.toMatchObject({
        code: 409000,
      });
    });
  });
});
