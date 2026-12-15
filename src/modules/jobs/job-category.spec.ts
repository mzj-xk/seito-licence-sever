import {
  bookingStartInMin,
  hktDateKey,
  hktYearMonth,
  resolveJobCategory,
} from './job-category.js';

const NOW = new Date('2026-12-15T04:00:00.000Z'); // HKT 12:00

describe('job-category', () => {
  it('hktDateKey 按 UTC+8 换算日期', () => {
    expect(hktDateKey(new Date('2026-12-15T15:59:00.000Z'))).toBe('2026-12-15');
    expect(hktDateKey(new Date('2026-12-15T16:00:00.000Z'))).toBe('2026-12-16');
  });

  it('hktYearMonth 取 HKT 年月', () => {
    expect(hktYearMonth(new Date('2026-12-31T16:30:00.000Z'))).toEqual({
      year: 2027,
      month: 1,
    });
  });

  it('Urgent 优先级最高', () => {
    expect(
      resolveJobCategory(
        {
          priority: 'URGENT',
          expectedArriveAt: new Date('2026-12-15T08:00:00.000Z'),
          shop: { maActive: false },
        },
        NOW,
      ),
    ).toBe('urgent');
  });

  it('今天有预订时间 → booked_today', () => {
    expect(
      resolveJobCategory(
        {
          priority: 'NORMAL',
          expectedArriveAt: new Date('2026-12-15T08:00:00.000Z'),
          shop: { maActive: false },
        },
        NOW,
      ),
    ).toBe('booked_today');
  });

  it('无保养合约 → no_ma', () => {
    expect(
      resolveJobCategory(
        {
          priority: 'NORMAL',
          expectedArriveAt: null,
          shop: { maActive: false },
        },
        NOW,
      ),
    ).toBe('no_ma');
  });

  it('未来日期预订 → booked_future', () => {
    expect(
      resolveJobCategory(
        {
          priority: 'NORMAL',
          expectedArriveAt: new Date('2026-12-20T08:00:00.000Z'),
          shop: { maActive: true },
        },
        NOW,
      ),
    ).toBe('booked_future');
  });

  it('其余 → normal', () => {
    expect(
      resolveJobCategory(
        {
          priority: 'NORMAL',
          expectedArriveAt: null,
          shop: { maActive: true },
        },
        NOW,
      ),
    ).toBe('normal');
  });

  it('bookingStartInMin 只在 0..60 分钟内返回值', () => {
    expect(bookingStartInMin(null, NOW)).toBeNull();
    expect(bookingStartInMin(new Date('2026-12-15T05:00:00.000Z'), NOW)).toBe(
      60,
    );
    expect(
      bookingStartInMin(new Date('2026-12-15T05:01:00.000Z'), NOW),
    ).toBeNull();
    expect(
      bookingStartInMin(new Date('2026-12-15T03:00:00.000Z'), NOW),
    ).toBeNull();
  });
});
