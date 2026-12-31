import type { ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import {
  SessionExpiredException,
  SessionInvalidException,
  SessionRevokedException,
} from './business.exception.js';
import type { RequestWithTrace } from './request-with-trace.js';
import { SessionGuard } from './session.guard.js';
import type { PrismaService } from '../../prisma/prisma.service.js';

function createGuard(options: { isPublic?: boolean; session?: unknown }) {
  const reflector = {
    getAllAndOverride: vi.fn().mockReturnValue(options.isPublic ?? false),
  } as unknown as Reflector;

  const prisma = {
    $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    appSession: {
      findUnique: vi.fn().mockResolvedValue(options.session ?? null),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    appDeviceToken: {
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const config = {
    get: vi.fn((name: string) =>
      name === 'SESSION_CUTOFF_HOUR' ? 2 : undefined,
    ),
  } as unknown as ConfigService;

  return {
    guard: new SessionGuard(
      reflector,
      prisma as unknown as PrismaService,
      config,
    ),
    prisma,
  };
}

function createContext(request: RequestWithTrace): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function createRequest(authorization?: string): RequestWithTrace {
  return {
    method: 'GET',
    originalUrl: '/api/jobs',
    headers: authorization ? { authorization } : {},
  } as RequestWithTrace;
}

describe('SessionGuard', () => {
  it('@Public 接口直接放行', async () => {
    const { guard, prisma } = createGuard({ isPublic: true });

    await expect(
      guard.canActivate(createContext(createRequest())),
    ).resolves.toBe(true);
    expect(prisma.appSession.findUnique).not.toHaveBeenCalled();
  });

  it('缺少 token 抛 401100', async () => {
    const { guard } = createGuard({});

    await expect(
      guard.canActivate(createContext(createRequest())),
    ).rejects.toBeInstanceOf(SessionInvalidException);
  });

  it('token 不存在抛 401100', async () => {
    const { guard } = createGuard({ session: null });

    await expect(
      guard.canActivate(createContext(createRequest('Bearer nope'))),
    ).rejects.toBeInstanceOf(SessionInvalidException);
  });

  it('被顶掉的会话抛 401101', async () => {
    const { guard } = createGuard({
      session: {
        staffCode: '0001018',
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: new Date(),
        createdAt: new Date(),
      },
    });

    await expect(
      guard.canActivate(createContext(createRequest('Bearer token-1'))),
    ).rejects.toBeInstanceOf(SessionRevokedException);
  });

  it('过期会话抛 401102 并删除该行', async () => {
    const { guard, prisma } = createGuard({
      session: {
        staffCode: '0001018',
        expiresAt: new Date(Date.now() - 1),
        revokedAt: null,
        createdAt: new Date(),
      },
    });

    await expect(
      guard.canActivate(createContext(createRequest('Bearer token-1'))),
    ).rejects.toBeInstanceOf(SessionExpiredException);
    expect(prisma.appSession.deleteMany).toHaveBeenCalledWith({
      where: { token: 'token-1' },
    });
    expect(prisma.appDeviceToken.deleteMany).toHaveBeenCalledWith({
      where: { staffCode: '0001018' },
    });
  });

  it('跨过每日截点的旧会话抛 401102（即使 expiresAt 未到）', async () => {
    const { guard, prisma } = createGuard({
      session: {
        staffCode: '0001018',
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: null,
        createdAt: new Date(Date.now() - 25 * 3_600_000),
      },
    });

    await expect(
      guard.canActivate(createContext(createRequest('Bearer token-1'))),
    ).rejects.toBeInstanceOf(SessionExpiredException);
    expect(prisma.appSession.deleteMany).toHaveBeenCalledWith({
      where: { token: 'token-1' },
    });
    expect(prisma.appDeviceToken.deleteMany).toHaveBeenCalledWith({
      where: { staffCode: '0001018' },
    });
  });

  it('有效会话放行并注入 staffId', async () => {
    const { guard } = createGuard({
      session: {
        staffCode: '0001018 ',
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: null,
        createdAt: new Date(),
      },
    });
    const request = createRequest('Bearer token-1');

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
    expect(request.staffId).toBe('0001018');
  });
});
