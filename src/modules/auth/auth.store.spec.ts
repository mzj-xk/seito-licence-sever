import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { AuthStore } from './auth.store.js';

function createPrismaMock() {
  return {
    staffOtp: {
      upsert: vi.fn(),
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
      updateMany: vi.fn(),
    },
    session: {
      create: vi.fn(),
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
}

const stores: AuthStore[] = [];

function createStore() {
  const prisma = createPrismaMock();
  const store = new AuthStore(prisma as unknown as PrismaService);
  stores.push(store);
  return { store, prisma };
}

afterEach(() => {
  for (const store of stores.splice(0)) {
    store.onModuleDestroy();
  }
});

describe('AuthStore（Prisma 持久化）', () => {
  it('saveOtp 按 staffId upsert，时间转成 Date', async () => {
    const { store, prisma } = createStore();
    const expiresAt = Date.now() + 60_000;

    await store.saveOtp('0001018', {
      codeHash: 'hash',
      expiresAt,
      attempts: 0,
      usedAt: null,
    });

    expect(prisma.staffOtp.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { staffId: '0001018' },
        create: expect.objectContaining({
          staffId: '0001018',
          codeHash: 'hash',
          expiresAt: new Date(expiresAt),
          usedAt: null,
        }),
      }),
    );
  });

  it('findOtp 返回数字时间戳；过期时删除并返回 null', async () => {
    const { store, prisma } = createStore();
    const expiresAt = new Date(Date.now() + 60_000);
    const createdAt = new Date();

    prisma.staffOtp.findUnique.mockResolvedValue({
      staffId: '0001018',
      codeHash: 'hash',
      expiresAt,
      attempts: 2,
      usedAt: null,
      createdAt,
    });

    await expect(store.findOtp('0001018')).resolves.toEqual({
      codeHash: 'hash',
      expiresAt: expiresAt.getTime(),
      attempts: 2,
      usedAt: null,
      createdAt: createdAt.getTime(),
    });

    prisma.staffOtp.findUnique.mockResolvedValue({
      staffId: '0001018',
      codeHash: 'hash',
      expiresAt: new Date(Date.now() - 1),
      attempts: 0,
      usedAt: null,
      createdAt,
    });

    await expect(store.findOtp('0001018')).resolves.toBeNull();
    expect(prisma.staffOtp.deleteMany).toHaveBeenCalledWith({
      where: { staffId: '0001018' },
    });
  });

  it('updateOtp 支持累加次数与核销时间', async () => {
    const { store, prisma } = createStore();
    const usedAt = Date.now();

    await store.updateOtp('0001018', { attempts: 3, usedAt });

    expect(prisma.staffOtp.updateMany).toHaveBeenCalledWith({
      where: { staffId: '0001018' },
      data: { attempts: 3, usedAt: new Date(usedAt) },
    });
  });

  it('saveSession / findSession 走 li_session，过期时删除', async () => {
    const { store, prisma } = createStore();
    const expiresAt = Date.now() + 60_000;

    await store.saveSession('token-1', { staffId: '0001018', expiresAt });

    expect(prisma.session.create).toHaveBeenCalledWith({
      data: {
        token: 'token-1',
        staffId: '0001018',
        expiresAt: new Date(expiresAt),
      },
    });

    prisma.session.findUnique.mockResolvedValue({
      token: 'token-1',
      staffId: '0001018',
      expiresAt: new Date(expiresAt),
      revokedAt: null,
    });

    await expect(store.findSession('token-1')).resolves.toEqual({
      status: 'active',
      staffId: '0001018',
      expiresAt,
    });

    prisma.session.findUnique.mockResolvedValue({
      token: 'token-1',
      staffId: '0001018',
      expiresAt: new Date(Date.now() - 1),
      revokedAt: null,
    });

    await expect(store.findSession('token-1')).resolves.toEqual({
      status: 'expired',
    });
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { token: 'token-1' },
    });
  });

  it('被撤销的会话返回 revoked', async () => {
    const { store, prisma } = createStore();

    prisma.session.findUnique.mockResolvedValue({
      token: 'token-1',
      staffId: '0001018',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
    });

    await expect(store.findSession('token-1')).resolves.toEqual({
      status: 'revoked',
    });
  });

  it('hasActiveSession 只看未撤销且未过期的会话', async () => {
    const { store, prisma } = createStore();

    prisma.session.count.mockResolvedValue(1);
    await expect(store.hasActiveSession('0001018')).resolves.toBe(true);
    expect(prisma.session.count).toHaveBeenCalledWith({
      where: {
        staffId: '0001018',
        revokedAt: null,
        expiresAt: { gt: expect.any(Date) },
      },
    });

    prisma.session.count.mockResolvedValue(0);
    await expect(store.hasActiveSession('0001018')).resolves.toBe(false);
  });

  it('replaceSession 在同一事务里撤销旧会话并创建新会话', async () => {
    const { store, prisma } = createStore();
    const expiresAt = Date.now() + 60_000;

    await store.replaceSession('0001018', 'new-token', expiresAt);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: {
        staffId: '0001018',
        revokedAt: null,
        token: { not: 'new-token' },
      },
      data: { revokedAt: expect.any(Date) },
    });
    expect(prisma.session.create).toHaveBeenCalledWith({
      data: {
        token: 'new-token',
        staffId: '0001018',
        expiresAt: new Date(expiresAt),
      },
    });
  });

  it('deleteSession 删除指定 token', async () => {
    const { store, prisma } = createStore();

    await store.deleteSession('token-1');

    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { token: 'token-1' },
    });
  });

  it('deleteOtp 清掉该员工的验证码', async () => {
    const { store, prisma } = createStore();

    await store.deleteOtp('0001018');

    expect(prisma.staffOtp.deleteMany).toHaveBeenCalledWith({
      where: { staffId: '0001018' },
    });
  });
});
