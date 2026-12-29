// History: stats, streak, calendar and recent list, computed from the on-device practice log.
// Pure: `now` is passed in, and days are the phone's local days.

/** The fields of a logged session History reads (a StoredSession fits). */
export interface LoggedSession {
  lessonId: string;
  durationSeconds: number;
  createdAt: string;
}

export interface HistoryStats {
  sessions: number;
  minutes: number;
  streakDays: number;
}

export interface CalendarDay {
  /** Local day, YYYY-MM-DD. */
  date: string;
  done: boolean;
  today: boolean;
  future: boolean;
}

export interface HistoryEntry {
  lessonId: string;
  title: string;
  minutes: number;
  at: Date;
}

export const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

const CALENDAR_WEEKS = 5;
const DAYS_PER_WEEK = 7;
const SECONDS_PER_MINUTE = 60;
/** Title for a logged lesson the catalog no longer lists. */
export const UNKNOWN_LESSON_TITLE = 'Meditation';

const pad = (n: number) => String(n).padStart(2, '0');

/** The local calendar day of `date`, as YYYY-MM-DD. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The local day `offset` days from `date` (negative goes back). */
function addDays(date: Date, offset: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
}

function practicedDays(sessions: readonly LoggedSession[]): ReadonlySet<string> {
  return new Set(sessions.map((s) => dayKey(new Date(s.createdAt))));
}

/** Consecutive days with a session, ending today. No session today is a streak of 0. */
export function streakDays(sessions: readonly LoggedSession[], now: Date): number {
  const days = practicedDays(sessions);
  let streak = 0;
  while (days.has(dayKey(addDays(now, -streak)))) streak += 1;
  return streak;
}

export function computeStats(sessions: readonly LoggedSession[], now: Date): HistoryStats {
  const seconds = sessions.reduce((sum, s) => sum + s.durationSeconds, 0);
  return {
    sessions: sessions.length,
    minutes: Math.round(seconds / SECONDS_PER_MINUTE),
    streakDays: streakDays(sessions, now),
  };
}

/** Five Monday-first weeks, the last one holding today. */
export function buildCalendar(sessions: readonly LoggedSession[], now: Date): CalendarDay[] {
  const days = practicedDays(sessions);
  const today = dayKey(now);
  const mondayOffset = (now.getDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
  const start = addDays(now, -mondayOffset - (CALENDAR_WEEKS - 1) * DAYS_PER_WEEK);
  return Array.from({ length: CALENDAR_WEEKS * DAYS_PER_WEEK }, (_, i) => {
    const date = dayKey(addDays(start, i));
    return { date, done: days.has(date), today: date === today, future: date > today };
  });
}

/** The first `limit` sessions as given (the log lists newest first), named by lesson title. */
export function recentEntries(
  sessions: readonly LoggedSession[],
  titleFor: (lessonId: string) => string | undefined,
  limit: number,
): HistoryEntry[] {
  return sessions.slice(0, limit).map((s) => ({
    lessonId: s.lessonId,
    title: titleFor(s.lessonId) ?? UNKNOWN_LESSON_TITLE,
    minutes: Math.round(s.durationSeconds / SECONDS_PER_MINUTE),
    at: new Date(s.createdAt),
  }));
}
