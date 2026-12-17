const HKT_OFFSET_MS = 8 * 60 * 60 * 1000;

/** 香港/澳门/内地门店统一 UTC+8，且无夏令时 */
export function hktDateKey(date: Date): string {
  return new Date(date.getTime() + HKT_OFFSET_MS).toISOString().slice(0, 10);
}

export function hktYearMonth(date: Date): { year: number; month: number } {
  const key = hktDateKey(date);
  return { year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) };
}

/** HKT 当天 00:00 对应的 UTC 时间，用于「仅今日」的范围过滤 */
export function hktDayStart(date: Date): Date {
  const shifted = new Date(date.getTime() + HKT_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - HKT_OFFSET_MS);
}

export const JobCategory = {
  Urgent: 'urgent',
  BookedToday: 'booked_today',
  NoMa: 'no_ma',
  BookedFuture: 'booked_future',
  Normal: 'normal',
} as const;

export type JobCategory = (typeof JobCategory)[keyof typeof JobCategory];

export interface CategoryInput {
  priority: string;
  expectedArriveAt: Date | null;
  shop: { maActive: boolean };
}

/**
 * 5 色分类，优先级与 PRD §3.1 一致：
 * Urgent → 有預訂時間(今天) → 沒有保養客戶 → 有預訂時間但不是今天 → 普通
 */
export function resolveJobCategory(
  input: CategoryInput,
  now: Date,
): JobCategory {
  if (input.priority === 'URGENT') {
    return JobCategory.Urgent;
  }

  const today = hktDateKey(now);

  if (input.expectedArriveAt && hktDateKey(input.expectedArriveAt) === today) {
    return JobCategory.BookedToday;
  }

  if (!input.shop.maActive) {
    return JobCategory.NoMa;
  }

  if (
    input.expectedArriveAt &&
    input.expectedArriveAt.getTime() > now.getTime()
  ) {
    return JobCategory.BookedFuture;
  }

  return JobCategory.Normal;
}

/** 距预订开始时间的分钟数，仅 ≤60 分钟时返回，用于「我現在過去」冲突警告 */
export function bookingStartInMin(
  expectedArriveAt: Date | null,
  now: Date,
): number | null {
  if (!expectedArriveAt) {
    return null;
  }

  const minutes = Math.ceil(
    (expectedArriveAt.getTime() - now.getTime()) / 60_000,
  );

  return minutes >= 0 && minutes <= 60 ? minutes : null;
}
