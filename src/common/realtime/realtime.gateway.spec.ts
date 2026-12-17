import { ConfigService } from '@nestjs/config';
import type { Server, Socket } from 'socket.io';
import { describe, expect, it, vi } from 'vitest';
import { AuthStore } from '../../modules/auth/auth.store.js';
import { SessionEvents } from '../../modules/auth/session-events.js';
import { FakeAuthStore } from '../../../test/support/fake-auth-store.js';
import { RealtimeGateway } from './realtime.gateway.js';

type Middleware = (
  client: Socket,
  next: (err?: Error) => void,
) => Promise<void> | void;

interface Harness {
  gateway: RealtimeGateway;
  middleware: Middleware;
  sessionEvents: SessionEvents;
  to: ReturnType<typeof vi.fn>;
  emit: ReturnType<typeof vi.fn>;
}

async function createHarness(options: {
  enforce: boolean;
  token?: string;
}): Promise<Harness> {
  const store = new FakeAuthStore();

  if (options.token) {
    await store.saveSession(options.token, {
      staffId: '0001018',
      expiresAt: Date.now() + 60_000,
    });
  }

  const sessionEvents = new SessionEvents();
  const gateway = new RealtimeGateway(
    store as unknown as AuthStore,
    new ConfigService({ AUTH_ENFORCE: options.enforce }),
    sessionEvents,
  );

  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));
  const use = vi.fn();

  gateway.afterInit({ use, to, emit } as unknown as Server);
  // @WebSocketServer() 由 Nest 注入，测试里手动挂上同一个 fake server
  (gateway as unknown as { server: unknown }).server = { to, emit };

  return {
    gateway,
    middleware: use.mock.calls[0]?.[0] as Middleware,
    sessionEvents,
    to,
    emit,
  };
}

function fakeSocket(
  auth: Record<string, unknown>,
  headers: Record<string, string> = {},
): Socket {
  return {
    id: 'sid-1',
    data: {},
    handshake: { auth, headers },
  } as unknown as Socket;
}

describe('RealtimeGateway 握手鉴权', () => {
  it('auth.token 有效时放行并记录 staffId', async () => {
    const { middleware } = await createHarness({ enforce: true, token: 'good' });
    const next = vi.fn<(err?: Error) => void>();
    const client = fakeSocket({ token: 'good' });

    await middleware(client, next);

    expect(next).toHaveBeenCalledWith();
    expect(client.data.staffId).toBe('0001018');
  });

  it('也接受 Authorization: Bearer 头', async () => {
    const { middleware } = await createHarness({ enforce: true, token: 'good' });
    const next = vi.fn<(err?: Error) => void>();

    await middleware(
      fakeSocket({}, { authorization: 'Bearer good' }),
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });

  it('AUTH_ENFORCE=true 时缺少/无效 token 拒绝握手', async () => {
    const { middleware } = await createHarness({ enforce: true });
    const next = vi.fn<(err?: Error) => void>();

    await middleware(fakeSocket({}), next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });

  it('AUTH_ENFORCE=false 时只记录不拒绝', async () => {
    const { middleware } = await createHarness({ enforce: false });
    const next = vi.fn<(err?: Error) => void>();

    await middleware(fakeSocket({}), next);

    expect(next).toHaveBeenCalledWith();
  });
});

describe('RealtimeGateway 房间与广播', () => {
  it('连接建立后加入 staff:<staffId> 房间', async () => {
    const { gateway } = await createHarness({ enforce: false });
    const join = vi.fn<() => void>();
    const client = {
      data: { staffId: '0001018' },
      join,
    } as unknown as Socket;

    gateway.handleConnection(client);

    expect(join).toHaveBeenCalledWith('staff:0001018');
  });

  it('emitToAll 走 server.emit', async () => {
    const { gateway, emit } = await createHarness({ enforce: false });

    gateway.emitToAll({ type: 'job.created' });

    expect(emit).toHaveBeenCalledWith('job.created', { type: 'job.created' });
  });

  it('emitToStaff 只推给对应工号的房间', async () => {
    const { gateway, to } = await createHarness({ enforce: false });

    gateway.emitToStaff('0001018', { type: 'session.revoked' });

    expect(to).toHaveBeenCalledWith('staff:0001018');
  });

  it('会话被顶掉时向该工号推送 session.revoked', async () => {
    const { sessionEvents, to } = await createHarness({ enforce: false });

    sessionEvents.revoked({
      staffId: '0001018',
      reason: 'signed_in_elsewhere',
    });

    expect(to).toHaveBeenCalledWith('staff:0001018');
  });
});
