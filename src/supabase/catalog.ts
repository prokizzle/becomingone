/** Explicit table mapping also keeps older BecomingOne clients on their original catalog. */
export function catalogTables(catalog: unknown) {
  if (catalog !== undefined && catalog !== 'becomingone' && catalog !== 'shanks') {
    throw new Error('Unknown meditation catalog');
  }
  const prefix = catalog === 'shanks' ? 'shanks_' : '';
  return {
    meditations: `${prefix}meditations`,
    chunks: `${prefix}chunks`,
    courses: `${prefix}courses`,
    reflections: `${prefix}reflections`,
    sessions: `${prefix}meditation_sessions`,
  };
}

/**
 * Where the catalog's practice log lives (SAT-135): Shanks keeps reflections and session history on
 * the phone; BecomingOne keeps them in its Supabase tables.
 */
export type PracticeStoreKind = 'device' | 'supabase';
export function practiceStoreFor(catalog: unknown): PracticeStoreKind {
  return catalog === 'shanks' ? 'device' : 'supabase';
}

const MEDITATION_COLUMNS = 'id,title,theme,has_chunks,duration,audio_url,cover_asset,mantra,author,ambient_url,ambient_label';
const CHUNK_COLUMNS = 'id,meditation_id,order_index,function,text,audio_url,duration';
const COURSE_COLUMNS = 'id,title,meditation_ids,description,cover_asset,sort_order,published_at';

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
  };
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
