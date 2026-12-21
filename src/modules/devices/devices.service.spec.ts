import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { DevicesService } from './devices.service.js';

function createService() {
  const prisma = {
    $transaction: vi.fn().mockResolvedValue([]),
    appDeviceToken: {
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      upsert: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([{ token: 't1' }, { token: 't2' }]),
    },
  };

  return {
    service: new DevicesService(prisma as unknown as PrismaService),
    prisma,
  };
}

describe('DevicesService', () => {
  it('上报 token 时删除该工号其它 token（单设备）', async () => {
    const { service, prisma } = createService();

    await service.register('t1', '0001018', 'android');

    expect(prisma.appDeviceToken.deleteMany).toHaveBeenCalledWith({
      where: { staffCode: '0001018', NOT: { token: 't1' } },
    });
    expect(prisma.appDeviceToken.upsert).toHaveBeenCalledWith({
      where: { token: 't1' },
      create: { token: 't1', staffCode: '0001018', platform: 'android' },
      update: { staffCode: '0001018', platform: 'android' },
    });
  });

  it('tokensOf 去重并过滤空工号', async () => {
    const { service, prisma } = createService();

    const tokens = await service.tokensOf(['0001018', '0001018', '']);

    expect(tokens).toEqual(['t1', 't2']);
    expect(prisma.appDeviceToken.findMany).toHaveBeenCalledWith({
      where: { staffCode: { in: ['0001018'] } },
      select: { token: true },
    });
  });

  it('没有工号时不查库', async () => {
    const { service, prisma } = createService();

    const tokens = await service.tokensOf([]);

    expect(tokens).toEqual([]);
    expect(prisma.appDeviceToken.findMany).not.toHaveBeenCalled();
  });

  it('登出/换设备可按工号或 token 删除', async () => {
    const { service, prisma } = createService();

    await service.removeByStaff('0001018');
    await service.remove('t1');

    expect(prisma.appDeviceToken.deleteMany).toHaveBeenCalledWith({
      where: { staffCode: '0001018' },
    });
    expect(prisma.appDeviceToken.deleteMany).toHaveBeenCalledWith({
      where: { token: 't1' },
    });
  });
});
