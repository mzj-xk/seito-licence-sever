/**
 * 登录会话的每日截点（PRD 2.3）：所有会话在每日凌晨 `SESSION_CUTOFF_HOUR`
 * （默认 02:00，香港时间 UTC+8，无夏令时）统一失效。
 *
 * 会话在登录成功时把 `expiresAt` 设为「下一个截点」，因此有效期永远不超过 24 小时；
 * 截点之后必须重新登录。
 */
const HK_OFFSET_MS = 8 * 3_600_000;
const DAY_MS = 86_400_000;

/** `now` 之后的下一个截点；正好在截点上时取次日（登录即刻可用满一天） */
export function nextSessionCutoff(now: Date, cutoffHour = 2): Date {
  const hk = new Date(now.getTime() + HK_OFFSET_MS);
  const todayCutoff =
    Date.UTC(
      hk.getUTCFullYear(),
      hk.getUTCMonth(),
      hk.getUTCDate(),
      cutoffHour,
    ) - HK_OFFSET_MS;

  return new Date(
    todayCutoff > now.getTime() ? todayCutoff : todayCutoff + DAY_MS,
  );
}

/** 当前登录窗口的起点（最近一个已过的截点） */
export function currentSessionWindowStart(now: Date, cutoffHour = 2): Date {
  return new Date(nextSessionCutoff(now, cutoffHour).getTime() - DAY_MS);
}
