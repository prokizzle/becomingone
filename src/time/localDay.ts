// The user's local calendar day, for screens that show "today": the streak, the calendar's today
// cell and the weekday greeting.

/** `YYYY-MM-DD` for the local calendar day that contains `nowMs`. */
export function localDayKey(nowMs: number): string {
  const now = new Date(nowMs);
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Milliseconds from `nowMs` to the next local midnight. Taken from the calendar rather than a
 * fixed 24 hours, so the 23- and 25-hour days of a daylight-saving change come out right.
 */
export function msUntilNextLocalDay(nowMs: number): number {
  const now = new Date(nowMs);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - nowMs;
}
