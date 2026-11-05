import Constants from 'expo-constants';
import {
  catalogColumns, catalogSourceFor, catalogTables, chunkBellReserveMsFor, chunkMinGapMsFor, chunkSessionFloorMsFor,
  practiceStoreFor, staticCatalogUrlFor, type CatalogSource, type PracticeStoreKind,
} from './catalog';
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session } from '@supabase/supabase-js';
import { authStorageKeyFor } from './authStorageKey';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
// Accept either name for the anon (publishable) key.
const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Flag-gated cutover: the app stays on Firebase until this is "true". */
const catalog = Constants.expoConfig?.extra?.meditationCatalog;
export const TABLES = catalogTables(catalog);
export const COLUMNS = catalogColumns(catalog);
/** Shanks Awareness Training's catalog: static files on Firebase Hosting since goodparts-dfkb. */
export const IS_SHANKS_CATALOG = catalog === 'shanks';
/**
 * Where this build reads its catalog (goodparts-dfkb): 'static' for Shanks, which has no Supabase
 * account, session bind or server-side deletion any more; 'supabase' for BecomingOne behind
 * EXPO_PUBLIC_USE_SUPABASE; 'firebase' otherwise.
 */
export const CATALOG_SOURCE: CatalogSource = catalogSourceFor(catalog, process.env.EXPO_PUBLIC_USE_SUPABASE === 'true');
/** The static catalog's URL (EXPO_PUBLIC_STATIC_CATALOG_URL overrides it for a local check), or null. */
export const STATIC_CATALOG_URL = staticCatalogUrlFor(catalog, process.env.EXPO_PUBLIC_STATIC_CATALOG_URL);
/** The shortest a chunk-built meditation runs (SAT-143), or null to play as built. */
export const CHUNK_SESSION_FLOOR_MS = chunkSessionFloorMsFor(catalog);
/** The least silence between two chunks (SAT-142), or 0 for none. */
export const CHUNK_MIN_GAP_MS = chunkMinGapMsFor(catalog);
/** The room a floored session keeps for its closing bell, rung or not (review of #1225), or 0. */
export const CHUNK_BELL_RESERVE_MS = chunkBellReserveMsFor(catalog);
/** True only for a build whose catalog, auth and session bind are on Supabase (BecomingOne behind the flag). */
export const USE_SUPABASE = CATALOG_SOURCE === 'supabase';
/** True for the Firebase path: the only one where the content hooks read Firestore. */
export const USE_FIREBASE_CATALOG = CATALOG_SOURCE === 'firebase';
/**
 * Where reflections and session history live (SAT-135): 'device' for Shanks, 'supabase' for
 * BecomingOne. Separate from USE_SUPABASE, which also gates the catalog, auth and the session bind.
 * Both apps keep it on the phone, whatever CATALOG_SOURCE says.
 */
export const PRACTICE_STORE: PracticeStoreKind = practiceStoreFor(catalog);

if (USE_SUPABASE && (!SUPABASE_URL || !SUPABASE_ANON_KEY)) {
  throw new Error(
    'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (or EXPO_PUBLIC_SUPABASE_KEY) are required when EXPO_PUBLIC_USE_SUPABASE=true',
  );
}

// Fall back to harmless placeholders when the env is absent. `src/firebase/*`
// imports this module unconditionally (for the USE_SUPABASE flag), so module
// load runs in every build — including Firebase-only builds with no Supabase
// env (e.g. the production EAS profile). `createClient` throws on an empty URL,
// which would crash such a build at startup even with the flag OFF. The guard
// above still throws when the flag is ON with missing config, so a real
// misconfiguration is never masked. (Diverges from the goodparts copy on
// purpose — BO loads this from always-imported code.)
const CLIENT_URL = SUPABASE_URL || 'https://placeholder.supabase.co';
/** Where the session is stored: supabase-js's own default key, named so it can be cleared (SAT-139). */
export const AUTH_STORAGE_KEY = authStorageKeyFor(CLIENT_URL);

// On the static path the client is constructed (this module is imported everywhere) but must never
// read the stored session or call the retired backend: an upgraded Shanks phone still holds its
// anonymous session, and only the local account may read it (localAccountInstance.ts takes the
// uid over, then removes the key). Loading or refreshing it here would race that migration.
const CLIENT_KEEPS_SESSION = CATALOG_SOURCE !== 'static';

export const supabase = createClient(
  CLIENT_URL,
  SUPABASE_ANON_KEY || 'placeholder-anon-key',
  {
    auth: {
      storage: AsyncStorage,
      storageKey: AUTH_STORAGE_KEY,
      autoRefreshToken: CLIENT_KEEPS_SESSION,
      persistSession: CLIENT_KEEPS_SESSION,
      detectSessionInUrl: false,
    },
  },
);

let signInInFlight: Promise<string> | null = null;

type AnonymousSessionListener = (session: Session) => void;
let anonymousSessionListener: AnonymousSessionListener | null = null;

/**
 * Registers the one listener told about each anonymous session ensureSupabaseAuth mints, after
 * signInAnonymously has resolved (so never inside an onAuthStateChange callback). The session bind
 * registers here (appSessionBind.ts; GOO-1009, BOI-24); a listener rather than an import keeps
 * config.ts free of that module's Sentry import and of an import cycle.
 */
export function onAnonymousSessionMinted(listener: AnonymousSessionListener): void {
  anonymousSessionListener = listener;
}

function notifyAnonymousSessionMinted(session: Session | null): void {
  if (!session || !anonymousSessionListener) return;
  try {
    anonymousSessionListener(session);
  } catch {
    // The listener is fire-and-forget and never throws by contract; a bug in it must not fail the
    // sign-in. The launch bind retries an unbound anonymous session on the next launch.
  }
}

/** Reuse the persisted anonymous session, or create one. Returns the user id. */
export async function ensureSupabaseAuth(): Promise<string> {
  if (!USE_SUPABASE) {
    throw new Error('ensureSupabaseAuth called while EXPO_PUBLIC_USE_SUPABASE is not enabled');
  }
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  // Surface a read failure instead of silently creating a second anonymous user.
  if (sessionError) throw sessionError;
  if (session?.user) return session.user.id;

  // De-dupe concurrent callers so two simultaneous calls don't each create an
  // anonymous user (the same race we guard in the RevenueCat identify path).
  signInInFlight ??= (async () => {
    try {
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error || !data.user) throw error ?? new Error('Supabase anonymous sign-in failed');
      notifyAnonymousSessionMinted(data.session);
      return data.user.id;
    } finally {
      signInInFlight = null;
    }
  })();
  return signInInFlight;
}
