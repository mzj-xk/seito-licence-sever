import { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { AuthStore } from '../../modules/auth/auth.store.js';
import { FakeAuthStore } from '../../../test/support/fake-auth-store.js';
import {
  SessionInvalidException,
  SessionRevokedException,
} from './business.exception.js';
import { ErrorCode } from './error-codes.js';
import type { RequestWithTrace } from './request-with-trace.js';
import { SessionGuard } from './session.guard.js';

function createStore(): FakeAuthStore {
  return new FakeAuthStore();
}

function createRequest(
  overrides: Partial<RequestWithTrace> = {},
): RequestWithTrace {
  return {
    method: 'GET',
    originalUrl: '/api/jobs',
    headers: {},
    ...overrides,
  } as RequestWithTrace;
}

function httpContext(request: RequestWithTrace): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function createGuard(
  store: FakeAuthStore,
  options: { enforce: boolean; isPublic?: boolean },
): SessionGuard {
  const reflector = {
    getAllAndOverride: () => options.isPublic ?? false,
  } as unknown as Reflector;

  return new SessionGuard(
    reflector,
    store as unknown as AuthStore,
    new ConfigService({ AUTH_ENFORCE: options.enforce }),
  );
}

describe('SessionGuard', () => {
  it('有效 token 放行并把 staffId 写进请求', async () => {
    const store = createStore();
    await store.saveSession('token-1', {
      staffId: '0001018',
      expiresAt: Date.now() + 60_000,
    });

    const request = createRequest({
      headers: { authorization: 'Bearer token-1' },
    });

    await expect(
      createGuard(store, { enforce: true }).canActivate(httpContext(request)),
    ).resolves.toBe(true);
    expect(request.staffId).toBe('0001018');
  });

  it('AUTH_ENFORCE=true 时缺少 token 抛 401 / 401100', async () => {
    const guard = createGuard(createStore(), { enforce: true });

    await expect(guard.canActivate(httpContext(createRequest()))).rejects.toMatchObject(
      {
        code: ErrorCode.UNAUTHORIZED,
      },
    );
    await expect(
      guard.canActivate(httpContext(createRequest())),
    ).rejects.toBeInstanceOf(SessionInvalidException);
  });

  it('AUTH_ENFORCE=true 时无效 token 抛 401 / 401100', async () => {
    const guard = createGuard(createStore(), { enforce: true });

    await expect(
      guard.canActivate(
        httpContext(createRequest({ headers: { authorization: 'Bearer nope' } })),
      ),
    ).rejects.toBeInstanceOf(SessionInvalidException);
  });

  it('被顶掉的 token 返回 401101', async () => {
    const store = createStore();
    await store.saveSession('kicked', {
      staffId: '0001018',
      expiresAt: Date.now() + 60_000,
    });
    store.revoke('kicked');
    const guard = createGuard(store, { enforce: true });

    await expect(
      guard.canActivate(
        httpContext(
          createRequest({ headers: { authorization: 'Bearer kicked' } }),
        ),
      ),
    ).rejects.toMatchObject({ code: ErrorCode.SESSION_REVOKED });
    await expect(
      guard.canActivate(
        httpContext(
          createRequest({ headers: { authorization: 'Bearer kicked' } }),
        ),
      ),
    ).rejects.toBeInstanceOf(SessionRevokedException);
  });

  it('过期 token 返回 401102', async () => {
    const store = createStore();
    await store.saveSession('expired', {
      staffId: '0001018',
      expiresAt: Date.now() - 1,
    });
    const guard = createGuard(store, { enforce: true });

    await expect(
      guard.canActivate(
        httpContext(
          createRequest({ headers: { authorization: 'Bearer expired' } }),
        ),
      ),
    ).rejects.toMatchObject({ code: ErrorCode.SESSION_EXPIRED });
  });

  it('AUTH_ENFORCE=false 时缺少 token 只放行不拦截', async () => {
    const guard = createGuard(createStore(), { enforce: false });

    await expect(
      guard.canActivate(httpContext(createRequest())),
    ).resolves.toBe(true);
  });

  it('@Public 标记的接口无需 token', async () => {
    const guard = createGuard(createStore(), { enforce: true, isPublic: true });

    await expect(
      guard.canActivate(httpContext(createRequest())),
    ).resolves.toBe(true);
  });

  it('非 http 上下文（WebSocket）不在这里处理', async () => {
    const context = {
      getType: () => 'ws',
    } as unknown as ExecutionContext;

    await expect(
      createGuard(createStore(), { enforce: true }).canActivate(context),
    ).resolves.toBe(true);
  });

  it('非 Bearer 方案的 Authorization 头视为未携带', async () => {
    const guard = createGuard(createStore(), { enforce: true });

    await expect(
      guard.canActivate(
        httpContext(createRequest({ headers: { authorization: 'Basic abc' } })),
      ),
    ).rejects.toBeInstanceOf(SessionInvalidException);
  });
});
