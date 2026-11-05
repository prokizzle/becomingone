import { CHUNK_SESSION_FLOOR_MS, CLOSING_BELL_RESERVE_MS, MIN_CHUNK_GAP_MS } from '../playback/chunkFloor';
/** Explicit table mapping also keeps older BecomingOne clients on their original catalog. */
export function catalogTables(catalog: unknown) {
  if (catalog !== undefined && catalog !== 'becomingone' && catalog !== 'shanks') {
    throw new Error('Unknown meditation catalog');
  }
  const shanks = catalog === 'shanks';
  const prefix = shanks ? 'shanks_' : '';
  return {
    meditations: `${prefix}meditations`,
    chunks: `${prefix}chunks`,
    courses: `${prefix}courses`,
    reflections: `${prefix}reflections`,
    sessions: `${prefix}meditation_sessions`,
    // Course sessions and their talks exist only in the Shanks catalog (SAT-130).
    talks: shanks ? 'shanks_talks' : null,
    courseSessions: shanks ? 'shanks_course_sessions' : null,
  };
}

/** The shortest a chunk-built meditation may run, in ms (SAT-143): Shanks only; BecomingOne plays as built. */
export function chunkSessionFloorMsFor(catalog: unknown): number | null {
  return catalog === 'shanks' ? CHUNK_SESSION_FLOOR_MS : null;
}

/** The least silence between two chunks, in ms (SAT-142): Shanks only; BecomingOne keeps none. */
export function chunkMinGapMsFor(catalog: unknown): number {
  return catalog === 'shanks' ? MIN_CHUNK_GAP_MS : 0;
}

/** The room kept for the closing bell, rung or not, in ms (review of #1225): Shanks only. */
export function chunkBellReserveMsFor(catalog: unknown): number {
  return catalog === 'shanks' ? CLOSING_BELL_RESERVE_MS : 0;
}

/**
 * Where the catalog's practice log lives: on the phone, for both apps (Shanks since SAT-135,
 * BecomingOne since BOI-42). The Supabase practice log is kept behind the switch for its tests and
 * history; no app selects it.
 */
export type PracticeStoreKind = 'device' | 'supabase';
export function practiceStoreFor(_catalog: unknown): PracticeStoreKind {
  return 'device';
}

const MEDITATION_COLUMNS = 'id,title,theme,has_chunks,duration,audio_url,cover_asset,mantra,author,ambient_url,ambient_label';
const CHUNK_COLUMNS = 'id,meditation_id,order_index,function,text,audio_url,duration';
const COURSE_COLUMNS = 'id,title,meditation_ids,description,cover_asset,sort_order,published_at';
const TALK_COLUMNS = 'id,title,author,duration,audio_url,cover_asset,status';
const COURSE_SESSION_COLUMNS =
  'id,course_id,order_index,title,description,talk_id,meditation_id,notice,cover_asset,status';

/**
 * Columns each catalog read selects. Shanks content carries a draft status that only a content
 * reviewer ever reads (SAT-126); the BecomingOne tables have no such column, so asking for it
 * there would fail every read.
 */
export function catalogColumns(catalog: unknown) {
  const draftStage = catalogTables(catalog).meditations === 'shanks_meditations';
  const withStatus = (columns: string) => (draftStage ? `${columns},status` : columns);
  return {
    meditations: withStatus(MEDITATION_COLUMNS),
    chunks: CHUNK_COLUMNS,
    courses: withStatus(COURSE_COLUMNS),
    // Both tables came with the draft stage already in place, so status is always there.
    talks: draftStage ? TALK_COLUMNS : null,
    courseSessions: draftStage ? COURSE_SESSION_COLUMNS : null,
  };
}

/**
 * True when a read names a table the server does not have yet: PostgREST's schema-cache miss
 * (PGRST205) or Postgres' undefined table (42P01). An OTA can reach phones before the SAT-130
 * migration applies, so the course-session reads treat that as "no sessions" and the course stays
 * the flat course it was.
 */
export function isMissingTableError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { code } = error as { code?: unknown };
  return code === 'PGRST205' || code === '42P01';
}

/**
 * True only while the app is ahead of the migration that adds the Shanks draft status
 * (20261009005000, SAT-126). A select naming a missing column fails whole and would empty the
 * library, so the read retries without it.
 */
export function isMissingStatusColumnError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return code === '42703' && typeof message === 'string' && message.includes('.status');
}

const STATUS_SUFFIX = ',status';

/**
 * Runs a catalog read with `columns`, and once more without `status` if the server does not have
 * that column yet. Rows read that way carry no status, which the mappers treat as published.
 */
export async function selectWithStatusFallback<T>(
  columns: string,
  run: (columns: string) => PromiseLike<{ data: T | null; error: unknown }>,
): Promise<{ data: T | null; error: unknown }> {
  const first = await run(columns);
  if (!columns.endsWith(STATUS_SUFFIX) || !isMissingStatusColumnError(first.error)) return first;
  return run(columns.slice(0, -STATUS_SUFFIX.length));
}

/**
 * Where a build reads its catalog (goodparts-dfkb): Shanks from the static catalog on Firebase
 * Hosting, with no Supabase at all; BecomingOne from Supabase when EXPO_PUBLIC_USE_SUPABASE is
 * "true", else from Firebase as it always has.
 */
export type CatalogSource = 'firebase' | 'supabase' | 'static';
export function catalogSourceFor(catalog: unknown, useSupabaseEnv: boolean): CatalogSource {
  if (catalog === 'shanks') return 'static';
  return useSupabaseEnv ? 'supabase' : 'firebase';
}

/** The published Shanks catalog (backend/firebase/hosting/shanks-content, tools/meditation-pipeline/static_catalog.py). */
export const DEFAULT_STATIC_CATALOG_URL = 'https://shanks-content.web.app/catalog.json';

/**
 * The static catalog's URL, or null for a catalog that has none. `override` is
 * EXPO_PUBLIC_STATIC_CATALOG_URL, for a local `firebase emulators:start` check; empty means unset.
 */
export function staticCatalogUrlFor(catalog: unknown, override: string | undefined): string | null {
  if (catalog !== 'shanks') return null;
  return override ? override : DEFAULT_STATIC_CATALOG_URL;
}
