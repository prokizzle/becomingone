import { supabase, ensureSupabaseAuth, COLUMNS, TABLES } from './config';
import {
  rowToMeditation, rowToChunk, rowToCourse, rowToTalk, assembleCourseSessions,
  type MeditationRow, type ChunkRow, type CourseRow, type CourseSessionRow, type TalkRow,
} from './mappers';
import type { Meditation, Chunk, Course, CourseSession, Talk } from '../firebase/firestore';
import { isMissingTableError, selectWithStatusFallback } from './catalog';

const MED_COLS = COLUMNS.meditations;
const CHUNK_COLS = COLUMNS.chunks;
const COURSE_COLS = COLUMNS.courses;

export async function listMeditations(): Promise<Meditation[]> {
  await ensureSupabaseAuth();
  const { data, error } = await selectWithStatusFallback(MED_COLS, (cols) =>
    supabase.from(TABLES.meditations).select<string, MeditationRow>(cols));
  if (error) throw error;
  return (data as MeditationRow[]).map(rowToMeditation);
}

export async function getMeditation(id: string): Promise<Meditation | null> {
  await ensureSupabaseAuth();
  const { data, error } = await selectWithStatusFallback(MED_COLS, (cols) =>
    supabase.from(TABLES.meditations).select<string, MeditationRow>(cols).eq('id', id).maybeSingle());
  if (error) throw error;
  return data ? rowToMeditation(data as MeditationRow) : null;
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
