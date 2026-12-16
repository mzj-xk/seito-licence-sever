import { ConfigService } from '@nestjs/config';
import type { Server, Socket } from 'socket.io';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthStore } from '../auth/auth.store.js';
import { JobsGateway } from './jobs.gateway.js';

type Middleware = (client: Socket, next: (err?: Error) => void) => void;

const stores: AuthStore[] = [];

function createGateway(options: { enforce: boolean; token?: string }) {
  const store = new AuthStore();
  stores.push(store);

  if (options.token) {
    store.saveSession(options.token, {
      staffId: '0001018',
      expiresAt: Date.now() + 60_000,
    });
  }

  const gateway = new JobsGateway(
    store,
    new ConfigService({ AUTH_ENFORCE: options.enforce }),
  );

  let middleware: Middleware | undefined;
  gateway.afterInit({
    use: (fn: Middleware) => {
      middleware = fn;
    },
  } as unknown as Server);

  return middleware!;
}

function fakeSocket(
  auth: Record<string, unknown>,
  headers: Record<string, string> = {},
): Socket {
  return { id: 'sid-1', handshake: { auth, headers } } as unknown as Socket;
}

afterEach(() => {
  for (const store of stores.splice(0)) {
    store.onModuleDestroy();
  }
});

describe('JobsGateway 握手鉴权', () => {
  it('auth.token 有效时放行', () => {
    const middleware = createGateway({ enforce: true, token: 'good' });
    const next = vi.fn<(err?: Error) => void>();

    middleware(fakeSocket({ token: 'good' }), next);

    expect(next).toHaveBeenCalledWith();
  });

  it('也接受 Authorization: Bearer 头', () => {
    const middleware = createGateway({ enforce: true, token: 'good' });
    const next = vi.fn<(err?: Error) => void>();

    middleware(fakeSocket({}, { authorization: 'Bearer good' }), next);

    expect(next).toHaveBeenCalledWith();
  });

  it('AUTH_ENFORCE=true 时缺少 token 拒绝握手', () => {
    const middleware = createGateway({ enforce: true });
    const next = vi.fn<(err?: Error) => void>();

    middleware(fakeSocket({}), next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });

  it('AUTH_ENFORCE=true 时无效 token 拒绝握手', () => {
    const middleware = createGateway({ enforce: true, token: 'good' });
    const next = vi.fn<(err?: Error) => void>();

    middleware(fakeSocket({ token: 'bad' }), next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });

  it('AUTH_ENFORCE=false 时只记录不拒绝', () => {
    const middleware = createGateway({ enforce: false });
    const next = vi.fn<(err?: Error) => void>();

    middleware(fakeSocket({}), next);

    expect(next).toHaveBeenCalledWith();
  });
});
