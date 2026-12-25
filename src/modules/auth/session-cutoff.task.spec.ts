import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SessionCutoffTask } from './session-cutoff.task.js';

function createTask(count = 0) {
  const prisma = {
    appSession: { updateMany: vi.fn().mockResolvedValue({ count }) },
  };
  const config = {
    get: vi.fn((name: string) =>
      name === 'SESSION_CUTOFF_HOUR' ? 2 : undefined,
    ),
  };

  return {
    task: new SessionCutoffTask(
      prisma as unknown as PrismaService,
      config as unknown as ConfigService,
    ),
    prisma,
  };
}

describe('SessionCutoffTask', () => {
  it('启动时把超过下一个截点的会话压到截点', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-24T03:00:00+08:00'));

    try {
      const { task, prisma } = createTask(2);
      const cutoff = new Date('2026-12-25T02:00:00+08:00');

      await task.onModuleInit();

      expect(prisma.appSession.updateMany).toHaveBeenCalledWith({
        where: { revokedAt: null, expiresAt: { gt: cutoff } },
        data: { expiresAt: cutoff },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('没有超期会话时也是一次幂等更新', async () => {
    const { task, prisma } = createTask(0);

    await task.onModuleInit();

    expect(prisma.appSession.updateMany).toHaveBeenCalledTimes(1);
  });
});
