import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PrismaService } from '../../prisma/prisma.service.js';
import { HealthService } from './health.service.js';

describe('HealthService', () => {
  let prisma: { $queryRaw: ReturnType<typeof vi.fn> };
  let service: HealthService;

  beforeEach(() => {
    prisma = { $queryRaw: vi.fn() };
    service = new HealthService(prisma as unknown as PrismaService);
  });

  it('数据库可用 → status=ok, db=up', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const result = await service.check();

    expect(result.status).toBe('ok');
    expect(result.db).toBe('up');
    expect(result.serverTime).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(result.uptimeSec).toBeGreaterThanOrEqual(0);
  });

  it('数据库不可用 → status=degraded, db=down（不抛异常）', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));

    const result = await service.check();

    expect(result.status).toBe('degraded');
    expect(result.db).toBe('down');
  });
});
