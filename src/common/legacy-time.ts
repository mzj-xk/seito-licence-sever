/**
 * 旧库时间列都是 `timestamp without time zone`，存的是香港本地时间（wall clock）。
 * 例如 `li_job_order.create_time = 2025-05-13 12:19:56` 表示 HKT 12:19。
 *
 * pg 驱动会把它当成 UTC 读出，直接 `toISOString()` 会比真实时间晚 8 小时，
 * 所以对外输出前统一减 8 小时；写入时用 `HKT_SQL_NOW` 写回同样的 wall clock。
 */
const HKT_OFFSET_MS = 8 * 60 * 60 * 1000;

/** 香港时区偏移（毫秒），写工单号等需要自己算日期时用 */
export const HKT_OFFSET = HKT_OFFSET_MS;

/** 旧库 naive 时间（HKT）→ UTC ISO 字符串 */
export function legacyIso(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }

  return new Date(value.getTime() - HKT_OFFSET_MS).toISOString();
}

/** 旧库 naive 时间（HKT）→ UTC Date，用于和 `new Date()` 比较 */
export function legacyDate(value: Date): Date {
  return new Date(value.getTime() - HKT_OFFSET_MS);
}

/** UTC Date → 旧库 naive 时间（HKT wall clock），写入时用 */
export function hktWallClock(value: Date): Date {
  return new Date(value.getTime() + HKT_OFFSET_MS);
}

/** 旧库 naive 时间（HKT）的日期键，如 `2025-05-13` */
export function legacyDateKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** 当前香港日期键，用于「今日」比较 */
export function hktTodayKey(now: Date = new Date()): string {
  return new Date(now.getTime() + HKT_OFFSET_MS).toISOString().slice(0, 10);
}
