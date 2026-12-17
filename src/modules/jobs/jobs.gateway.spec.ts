import { ConfigService } from '@nestjs/config';
import type { Server, Socket } from 'socket.io';
import { describe, expect, it, vi } from 'vitest';
import { AuthStore } from '../auth/auth.store.js';
import { FakeAuthStore } from '../../../test/support/fake-auth-store.js';
import { JobsGateway } from './jobs.gateway.js';

type Middleware = (
  client: Socket,
  next: (err?: Error) => void,
) => Promise<void> | void;

async function createGateway(options: {
  enforce: boolean;
  token?: string;
}): Promise<Middleware> {
  const store = new FakeAuthStore();

  if (options.token) {
    await store.saveSession(options.token, {
      staffId: '0001018',
      expiresAt: Date.now() + 60_000,
    });
  }

  const gateway = new JobsGateway(
    store as unknown as AuthStore,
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

describe('JobsGateway 握手鉴权', () => {
  it('auth.token 有效时放行', async () => {
    const middleware = await createGateway({ enforce: true, token: 'good' });
    const next = vi.fn<(err?: Error) => void>();

    await middleware(fakeSocket({ token: 'good' }), next);

    expect(next).toHaveBeenCalledWith();
  });

  it('也接受 Authorization: Bearer 头', async () => {
    const middleware = await createGateway({ enforce: true, token: 'good' });
    const next = vi.fn<(err?: Error) => void>();

    await middleware(fakeSocket({}, { authorization: 'Bearer good' }), next);

    expect(next).toHaveBeenCalledWith();
  });

  it('AUTH_ENFORCE=true 时缺少 token 拒绝握手', async () => {
    const middleware = await createGateway({ enforce: true });
    const next = vi.fn<(err?: Error) => void>();

    await middleware(fakeSocket({}), next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });

  it('AUTH_ENFORCE=true 时无效 token 拒绝握手', async () => {
    const middleware = await createGateway({ enforce: true, token: 'good' });
    const next = vi.fn<(err?: Error) => void>();

    await middleware(fakeSocket({ token: 'bad' }), next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });

  it('AUTH_ENFORCE=false 时只记录不拒绝', async () => {
    const middleware = await createGateway({ enforce: false });
    const next = vi.fn<(err?: Error) => void>();

    await middleware(fakeSocket({}), next);

    expect(next).toHaveBeenCalledWith();
  });
});
