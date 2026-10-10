import { supabase, ensureSupabaseAuth, COLUMNS, TABLES } from './config';
import {
  rowToMeditation, rowToChunk, rowToCourse,
  type MeditationRow, type ChunkRow, type CourseRow,
} from './mappers';
import type { Meditation, Chunk, Course } from '../firebase/firestore';
import { selectWithStatusFallback } from './catalog';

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
