import type { ReflectionRecord } from '../firebase/reflections';
import { timestampLike } from '../supabase/mappers';

/** Records stored by the device-wide practice log. */
export interface StoredReflection {
  id: string;
  lessonId: string;
  body: string;
  moods: string[];
  createdAt: string;
}

export interface StoredSession {
  clientSessionId: string;
  lessonId: string;
  durationSeconds: number;
  completed: boolean;
  createdAt: string;
}

const MAX_ID = 200;
export const MAX_BODY = 50_000;
const MAX_MOODS = 20;
const MAX_MOOD = 100;

export const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_ID;

const isTime = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));

export const isMoods = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length <= MAX_MOODS &&
  value.every((m) => typeof m === 'string' && m.length <= MAX_MOOD);

function parse(raw: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw);
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function readReflection(id: string, raw: string): StoredReflection | null {
  const r = parse(raw);
  if (
    !r ||
    r.id !== id ||
    !isId(r.lessonId) ||
    typeof r.body !== 'string' ||
    r.body.length > MAX_BODY ||
    !isMoods(r.moods) ||
    !isTime(r.createdAt)
  )
    return null;
  return { id, lessonId: r.lessonId, body: r.body, moods: r.moods, createdAt: r.createdAt };
}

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
  return s as unknown as StoredSession;
}

export function toRecord(r: StoredReflection): ReflectionRecord {
  return {
    id: r.id,
    lessonId: r.lessonId,
    body: r.body,
    moods: r.moods,
    createdAt: timestampLike(r.createdAt) as ReflectionRecord['createdAt'],
  };
}

export const newestFirst = (a: StoredReflection, b: StoredReflection) =>
  Date.parse(b.createdAt) - Date.parse(a.createdAt) || (a.id < b.id ? 1 : -1);
