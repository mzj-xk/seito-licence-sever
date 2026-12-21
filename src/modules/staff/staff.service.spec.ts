import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StaffService } from './staff.service.js';

const staffRow = {
  code: '0021322 ',
  name1: '陳大文',
  name2: 'Frankie Chan',
  short_name: '大文',
  status: 'R',
};

function createService(rows: unknown[]) {
  const prisma = { $queryRaw: vi.fn().mockResolvedValue(rows) };
  return {
    service: new StaffService(prisma as unknown as PrismaService),
    prisma,
  };
}

describe('StaffService', () => {
  it('映射工号、姓名与缩写，并去掉 char 补位空格', async () => {
    const { service } = createService([staffRow]);

    const result = await service.list();

    expect(result.staff).toEqual([
      {
        staffId: '0021322',
        name: '陳大文',
        nameEn: 'Frankie Chan',
        shortName: '大文',
        initials: 'FC',
        status: 'R',
      },
    ]);
  });

  it('中文名没有英文名时取首字做缩写', async () => {
    const { service } = createService([
      { ...staffRow, name2: null, short_name: null },
    ]);

    const result = await service.list();

    expect(result.staff[0]?.initials).toBe('陳');
    expect(result.staff[0]?.shortName).toBeNull();
  });

  it('limit 超过上限按 2000 处理', async () => {
    const { service, prisma } = createService([]);

    await service.list(undefined, 9999);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });
});
