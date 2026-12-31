import type { Server, Socket } from 'socket.io';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { SessionEvents } from '../../modules/auth/session-events.js';
import { RealtimeGateway } from './realtime.gateway.js';

type Middleware = (
  client: Socket,
  next: (err?: Error) => void,
) => Promise<void> | void;

function createHarness(session: unknown) {
  const prisma = {
    appSession: { findUnique: vi.fn().mockResolvedValue(session) },
  };
  const sessionEvents = new SessionEvents();
  const gateway = new RealtimeGateway(
    prisma as unknown as PrismaService,
    sessionEvents,
  );

  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));
  const use = vi.fn();

  gateway.afterInit({ use, to, emit } as unknown as Server);
  (gateway as unknown as { server: unknown }).server = { to, emit };

  return {
    gateway,
    sessionEvents,
    middleware: use.mock.calls[0]?.[0] as Middleware,
    to,
    emit,
  };
}

function fakeSocket(token?: string): Socket {
  return {
    id: 'sid-1',
    data: {},
    handshake: { auth: token ? { token } : {}, headers: {} },
  } as unknown as Socket;
}

describe('RealtimeGateway', () => {
  it('有效 token 放行并记录 staffCode', async () => {
    const { middleware } = createHarness({
      staffCode: '0001018 ',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
    });
    const next = vi.fn<(err?: Error) => void>();
    const client = fakeSocket('token-1');

    await middleware(client, next);

    expect(next).toHaveBeenCalledWith();
    expect(client.data.staffCode).toBe('0001018');
  });

  it('缺少 token / 无效 / 被撤销 / 过期都拒绝', async () => {
    for (const session of [
      null,
      {
        staffCode: '0001018',
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: new Date(),
      },
      {
        staffCode: '0001018',
        expiresAt: new Date(Date.now() - 1),
        revokedAt: null,
      },
    ]) {
      const { middleware } = createHarness(session);
      const next = vi.fn<(err?: Error) => void>();

      await middleware(fakeSocket('token-1'), next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    }

    const { middleware } = createHarness(null);
    const next = vi.fn<(err?: Error) => void>();
    await middleware(fakeSocket(), next);
    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });

  it('连接后加入 staff 房间', () => {
    const { gateway } = createHarness(null);
    const join = vi.fn<() => void>();

    gateway.handleConnection({
      data: { staffCode: '0001018' },
      join,
    } as unknown as Socket);

    expect(join).toHaveBeenCalledWith('staff:0001018');
  });

  it('会话被顶掉时向该工号推送 session.revoked', () => {
    const { sessionEvents, to } = createHarness(null);

    sessionEvents.revoked('0001018');

    expect(to).toHaveBeenCalledWith('staff:0001018');
  });

  it('每日截点到点时向所有连接广播 session.expired', () => {
    const { sessionEvents, emit } = createHarness(null);
    const cutoff = new Date('2026-12-24T18:00:00.000Z');

    sessionEvents.expired(cutoff);

    expect(emit).toHaveBeenCalledWith(
      'session.expired',
      expect.objectContaining({
        type: 'session.expired',
        subject: cutoff.toISOString(),
        data: { reason: 'daily_cutoff', cutoffAt: cutoff.toISOString() },
      }),
    );
  });

  describe('前台状态（推送决策）', () => {
    it('app.foreground / app.background 记录状态，断线清除', () => {
      const { gateway } = createHarness(null);
      const client = fakeSocket();
      (client.data as Record<string, unknown>).staffCode = '0001018';

      gateway.handleForeground(client);
      expect(gateway.isStaffForeground('0001018')).toBe(true);

      gateway.handleBackground(client);
      expect(gateway.isStaffForeground('0001018')).toBe(false);

      gateway.handleForeground(client);
      gateway.handleDisconnect(client);
      expect(gateway.isStaffForeground('0001018')).toBe(false);
    });

    it('未知工号按非前台处理', () => {
      const { gateway } = createHarness(null);

      expect(gateway.isStaffForeground('9999999')).toBe(false);
    });
  });
});
