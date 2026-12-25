import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionCutoffNotifier } from './session-cutoff.notifier.js';
import { SessionEvents } from './session-events.js';
import type { SessionExpiredPayload } from './session-events.js';

function createNotifier() {
  const events = new SessionEvents();
  const onExpired = vi.fn<(payload: SessionExpiredPayload) => void>();
  events.onExpired(onExpired);
  const config = {
    get: vi.fn((name: string) =>
      name === 'SESSION_CUTOFF_HOUR' ? 2 : undefined,
    ),
  };

  return {
    notifier: new SessionCutoffNotifier(
      events,
      config as unknown as ConfigService,
    ),
    onExpired,
  };
}

describe('SessionCutoffNotifier', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('01:59 启动 → 02:00 广播 session.expired，并重排次日', () => {
    vi.setSystemTime(new Date('2026-12-25T01:59:00+08:00'));
    const { notifier, onExpired } = createNotifier();

    notifier.onModuleInit();

    expect(onExpired).not.toHaveBeenCalled();

    vi.advanceTimersByTime(59_999);
    expect(onExpired).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onExpired).toHaveBeenCalledWith({
      reason: 'daily_cutoff',
      cutoffAt: new Date('2026-12-25T02:00:00+08:00').toISOString(),
    });

    vi.advanceTimersByTime(24 * 3_600_000);
    expect(onExpired).toHaveBeenCalledTimes(2);
    expect(onExpired).toHaveBeenLastCalledWith({
      reason: 'daily_cutoff',
      cutoffAt: new Date('2026-12-26T02:00:00+08:00').toISOString(),
    });

    notifier.onModuleDestroy();
  });

  it('销毁后不再触发', () => {
    vi.setSystemTime(new Date('2026-12-25T01:00:00+08:00'));
    const { notifier, onExpired } = createNotifier();

    notifier.onModuleInit();
    notifier.onModuleDestroy();

    vi.advanceTimersByTime(2 * 3_600_000);

    expect(onExpired).not.toHaveBeenCalled();
  });
});
