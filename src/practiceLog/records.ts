/** A finished session, as the device practice log stores it. */
export interface StoredSession {
  clientSessionId: string;
  lessonId: string;
  durationSeconds: number;
  completed: boolean;
  createdAt: string;
}

const MAX_ID = 200;

export const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_ID;

const isTime = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));

function parse(raw: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw);
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The stored session under `clientSessionId`, or null when the record is unreadable. */
export function readSession(clientSessionId: string, raw: string): StoredSession | null {
  const s = parse(raw);
  if (
    !s ||
    s.clientSessionId !== clientSessionId ||
    !isId(s.lessonId) ||
    !Number.isInteger(s.durationSeconds) ||
    (s.durationSeconds as number) < 0 ||
    typeof s.completed !== 'boolean' ||
    !isTime(s.createdAt)
  )
    return null;
  return {
    clientSessionId,
    lessonId: s.lessonId,
    durationSeconds: s.durationSeconds as number,
    completed: s.completed,
    createdAt: s.createdAt,
  };
}

/** Newest first; sessions stored in the same millisecond order by id, so the list is stable. */
export const newestFirst = (a: StoredSession, b: StoredSession): number =>
  Date.parse(b.createdAt) - Date.parse(a.createdAt) || (a.clientSessionId < b.clientSessionId ? 1 : -1);
