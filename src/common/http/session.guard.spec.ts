import { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthStore } from '../../modules/auth/auth.store.js';
import { SessionInvalidException } from './business.exception.js';
import { ErrorCode } from './error-codes.js';
import type { RequestWithTrace } from './request-with-trace.js';
import { SessionGuard } from './session.guard.js';

const stores: AuthStore[] = [];

function createStore(): AuthStore {
  const store = new AuthStore();
  stores.push(store);
  return store;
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
  store: AuthStore,
  options: { enforce: boolean; isPublic?: boolean },
): SessionGuard {
  const reflector = {
    getAllAndOverride: () => options.isPublic ?? false,
  } as unknown as Reflector;

  return new SessionGuard(
    reflector,
    store,
    new ConfigService({ AUTH_ENFORCE: options.enforce }),
  );
}

afterEach(() => {
  for (const store of stores.splice(0)) {
    store.onModuleDestroy();
  }
});

describe('SessionGuard', () => {
  it('有效 token 放行并把 staffId 写进请求', () => {
    const store = createStore();
    store.saveSession('token-1', {
      staffId: '0001018',
      expiresAt: Date.now() + 60_000,
    });

    const request = createRequest({
      headers: { authorization: 'Bearer token-1' },
    });

    expect(createGuard(store, { enforce: true }).canActivate(httpContext(request))).toBe(
      true,
    );
    expect(request.staffId).toBe('0001018');
  });

  it('AUTH_ENFORCE=true 时缺少 token 抛 401 / 401100', () => {
    const guard = createGuard(createStore(), { enforce: true });

    try {
      guard.canActivate(httpContext(createRequest()));
      throw new Error('expected guard to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(SessionInvalidException);
      expect((error as SessionInvalidException).getStatus()).toBe(401);
      expect((error as SessionInvalidException).code).toBe(
        ErrorCode.UNAUTHORIZED,
      );
    }
  });

  it('AUTH_ENFORCE=true 时无效或过期的 token 同样拒绝', () => {
    const store = createStore();
    store.saveSession('expired', {
      staffId: '0001018',
      expiresAt: Date.now() - 1,
    });
    const guard = createGuard(store, { enforce: true });

    expect(() =>
      guard.canActivate(
        httpContext(createRequest({ headers: { authorization: 'Bearer nope' } })),
      ),
    ).toThrow(SessionInvalidException);

    expect(() =>
      guard.canActivate(
        httpContext(
          createRequest({ headers: { authorization: 'Bearer expired' } }),
        ),
      ),
    ).toThrow(SessionInvalidException);
  });

  it('AUTH_ENFORCE=false 时缺少 token 只放行不拦截', () => {
    const guard = createGuard(createStore(), { enforce: false });

    expect(guard.canActivate(httpContext(createRequest()))).toBe(true);
  });

  it('@Public 标记的接口无需 token', () => {
    const guard = createGuard(createStore(), { enforce: true, isPublic: true });

    expect(guard.canActivate(httpContext(createRequest()))).toBe(true);
  });

  it('非 http 上下文（WebSocket）不在这里处理', () => {
    const context = {
      getType: () => 'ws',
    } as unknown as ExecutionContext;

    expect(
      createGuard(createStore(), { enforce: true }).canActivate(context),
    ).toBe(true);
  });

  it('非 Bearer 方案的 Authorization 头视为未携带', () => {
    const guard = createGuard(createStore(), { enforce: true });

    expect(() =>
      guard.canActivate(
        httpContext(createRequest({ headers: { authorization: 'Basic abc' } })),
      ),
    ).toThrow(SessionInvalidException);
  });
});
