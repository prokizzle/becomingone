import { supabase, ensureSupabaseAuth, CHUNK_BELL_RESERVE_MS, CHUNK_MIN_GAP_MS, CHUNK_SESSION_FLOOR_MS, COLUMNS, TABLES } from './config';
import { flooredMeditation } from '../playback/chunkFloor';
import {
  rowToMeditation, rowToChunk, rowToCourse, rowToTalk, assembleCourseSessions,
  type MeditationRow, type ChunkRow, type CourseRow, type CourseSessionRow, type TalkRow,
} from './mappers';
import type { Meditation, Chunk, Course, CourseSession, Talk } from '../firebase/firestore';
import { isMissingTableError, selectWithStatusFallback } from './catalog';

const MED_COLS = COLUMNS.meditations;
const CHUNK_COLS = COLUMNS.chunks;
const COURSE_COLS = COLUMNS.courses;

/**
 * PostgREST's `max_rows` (backend/supabase/config.toml): a response holds at most this many rows,
 * and says nothing when it cuts one short. Aggregates are off on the project, so the chunk
 * durations page through the rows instead.
 */
const CHUNK_PAGE_ROWS = 1000;

/** Each of `ids`' chunk durations, paged in a stable order so no row is read twice or missed. */
async function chunkDurations(ids: readonly string[]): Promise<Map<string, number[]>> {
  const durations = new Map<string, number[]>();
  for (let from = 0; ; from += CHUNK_PAGE_ROWS) {
    const { data, error } = await supabase
      .from(TABLES.chunks).select<string, Pick<ChunkRow, 'meditation_id' | 'duration'>>('meditation_id,duration')
      .in('meditation_id', ids)
      .order('meditation_id').order('id')
      .range(from, from + CHUNK_PAGE_ROWS - 1);
    if (error) throw error;
    const page = data ?? [];
    for (const { meditation_id: id, duration } of page) {
      if (id) durations.set(id, [...(durations.get(id) ?? []), Number(duration)]);
    }
    if (page.length < CHUNK_PAGE_ROWS) return durations;
  }
}

/**
 * Rows as the app shows and plays them: a chunk-built Shanks meditation of two or more chunks is
 * floored at 10:00 (SAT-143) and keeps its minimum gaps (SAT-142) and the closing bell's room, rung
 * or not (review of #1225), the length the player plays.
 * BecomingOne, with no floor, skips the chunk read.
 */
async function toMeditations(rows: readonly MeditationRow[]): Promise<Meditation[]> {
  const meditations = rows.map(rowToMeditation);
  const ids = meditations.filter((m) => m.hasChunks).map((m) => m.id);
  if (CHUNK_SESSION_FLOOR_MS === null || ids.length === 0) return meditations;
  const durations = await chunkDurations(ids);
  return meditations.map((m) =>
    flooredMeditation(m, CHUNK_SESSION_FLOOR_MS, durations.get(m.id) ?? [], CHUNK_MIN_GAP_MS, CHUNK_BELL_RESERVE_MS));
}

export async function listMeditations(): Promise<Meditation[]> {
  await ensureSupabaseAuth();
  const { data, error } = await selectWithStatusFallback(MED_COLS, (cols) =>
    supabase.from(TABLES.meditations).select<string, MeditationRow>(cols));
  if (error) throw error;
  return toMeditations(data as MeditationRow[]);
}

export async function getMeditation(id: string): Promise<Meditation | null> {
  await ensureSupabaseAuth();
  const { data, error } = await selectWithStatusFallback(MED_COLS, (cols) =>
    supabase.from(TABLES.meditations).select<string, MeditationRow>(cols).eq('id', id).maybeSingle());
  if (error) throw error;
  if (!data) return null;
  const [meditation] = await toMeditations([data as MeditationRow]);
  return meditation;
}

export async function getChunksForMeditation(meditationId: string): Promise<Chunk[]> {
  await ensureSupabaseAuth();
  const { data, error } = await supabase
    .from(TABLES.chunks).select<string, ChunkRow>(CHUNK_COLS)
    .eq('meditation_id', meditationId)
    .order('order_index', { ascending: true });
  if (error) throw error;
  return (data as ChunkRow[]).map(rowToChunk);
}

export async function listCourses(): Promise<Course[]> {
  await ensureSupabaseAuth();
  const { data, error } = await selectWithStatusFallback(COURSE_COLS, (cols) =>
    supabase.from(TABLES.courses).select<string, CourseRow>(cols));
  if (error) throw error;
  return (data as CourseRow[]).map(rowToCourse);
}

export async function getCourse(id: string): Promise<Course | null> {
  await ensureSupabaseAuth();
  const { data, error } = await selectWithStatusFallback(COURSE_COLS, (cols) =>
    supabase.from(TABLES.courses).select<string, CourseRow>(cols).eq('id', id).maybeSingle());
  if (error) throw error;
  return data ? rowToCourse(data as CourseRow) : null;
}

/**
 * A course's sessions, in order, each with its talk (SAT-130, Shanks). Empty for a flat course, for
 * a catalog without sessions (BecomingOne), and while the server is behind the migration.
 */
export async function listCourseSessions(courseId: string): Promise<CourseSession[]> {
  const sessionsTable = TABLES.courseSessions;
  const talksTable = TABLES.talks;
  if (!sessionsTable || !talksTable || !COLUMNS.courseSessions || !COLUMNS.talks) return [];
  await ensureSupabaseAuth();
  const sessions = await supabase
    .from(sessionsTable).select<string, CourseSessionRow>(COLUMNS.courseSessions)
    .eq('course_id', courseId)
    .order('order_index', { ascending: true });
  if (isMissingTableError(sessions.error)) return [];
  if (sessions.error) throw sessions.error;
  const rows = (sessions.data ?? []) as CourseSessionRow[];
  return assembleCourseSessions(rows, await readTalks(talksTable, COLUMNS.talks, rows));
}

/** The readable talks the sessions name; none while the talks table is missing. */
async function readTalks(table: string, columns: string, sessions: readonly CourseSessionRow[]): Promise<TalkRow[]> {
  const ids = [...new Set(sessions.map((r) => r.talk_id).filter((id): id is string => !!id))];
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from(table).select<string, TalkRow>(columns).in('id', ids);
  if (isMissingTableError(error)) return [];
  if (error) throw error;
  return (data ?? []) as TalkRow[];
}

/** One talk (SAT-130, Shanks), or null when it is not readable or the catalog has no talks. */
export async function getTalk(id: string): Promise<Talk | null> {
  if (!TABLES.talks || !COLUMNS.talks) return null;
  await ensureSupabaseAuth();
  const { data, error } = await supabase
    .from(TABLES.talks).select<string, TalkRow>(COLUMNS.talks).eq('id', id).maybeSingle();
  if (isMissingTableError(error)) return null;
  if (error) throw error;
  return data ? rowToTalk(data as TalkRow) : null;
}
