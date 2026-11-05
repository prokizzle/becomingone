import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { authStorageKeyFor } from '../supabase/authStorageKey';
import { createLocalAccount } from './localAccount';

/**
 * The Supabase project every shipped Shanks build signed in to. The static build has no Supabase
 * env (config.ts falls back to a placeholder URL there), so the legacy key cannot be derived from it.
 */
const LEGACY_SHANKS_SUPABASE_URL = 'https://leedktubqleobkmejral.supabase.co';
/** Where supabase-js kept the anonymous session in those builds: `sb-<project ref>-auth-token`. */
export const LEGACY_SHANKS_SESSION_KEY = authStorageKeyFor(LEGACY_SHANKS_SUPABASE_URL);

/**
 * The app's local account (goodparts-dfkb): used on the static catalog path only. The legacy key is
 * where supabase-js kept the anonymous session Shanks signed in with before, so an updated phone
 * keeps its practice data under the same uid.
 */
export const localAccount = createLocalAccount({
  storage: AsyncStorage,
  newId: randomUUID,
  legacySessionKey: LEGACY_SHANKS_SESSION_KEY,
});
