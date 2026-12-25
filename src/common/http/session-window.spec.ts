import { describe, expect, it } from 'vitest';
import {
  currentSessionWindowStart,
  nextSessionCutoff,
} from './session-window.js';

const hk = (value: string): Date => new Date(value);

describe('nextSessionCutoff（香港时间每日 02:00）', () => {
  it('凌晨 01:00 登录 → 当天 02:00 失效', () => {
    expect(
      nextSessionCutoff(hk('2026-12-24T01:00:00+08:00')).toISOString(),
    ).toBe(hk('2026-12-24T02:00:00+08:00').toISOString());
  });

  it('03:00 登录 → 次日 02:00 失效', () => {
    expect(
      nextSessionCutoff(hk('2026-12-24T03:00:00+08:00')).toISOString(),
    ).toBe(hk('2026-12-25T02:00:00+08:00').toISOString());
  });

  it('正好在截点登录 → 次日截点', () => {
    expect(
      nextSessionCutoff(hk('2026-12-24T02:00:00+08:00')).toISOString(),
    ).toBe(hk('2026-12-25T02:00:00+08:00').toISOString());
  });

  it('跨日：23:30 登录 → 次日 02:00', () => {
    expect(
      nextSessionCutoff(hk('2026-12-24T23:30:00+08:00')).toISOString(),
    ).toBe(hk('2026-12-25T02:00:00+08:00').toISOString());
  });

  it('截点小时可配置', () => {
    expect(
      nextSessionCutoff(hk('2026-12-24T03:00:00+08:00'), 4).toISOString(),
    ).toBe(hk('2026-12-24T04:00:00+08:00').toISOString());
  });
});

describe('currentSessionWindowStart', () => {
  it('03:00 时窗口起点是当天 02:00', () => {
    expect(
      currentSessionWindowStart(hk('2026-12-24T03:00:00+08:00')).toISOString(),
    ).toBe(hk('2026-12-24T02:00:00+08:00').toISOString());
  });

  it('01:00 时窗口起点是前一天 02:00', () => {
    expect(
      currentSessionWindowStart(hk('2026-12-24T01:00:00+08:00')).toISOString(),
    ).toBe(hk('2026-12-23T02:00:00+08:00').toISOString());
  });
});
