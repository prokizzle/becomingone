import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';
import type { SignInWithIdTokenCredentials } from '@supabase/supabase-js';

import { bumpAccountDataVersion } from '../account/accountDataVersion';
import { parsePendingClaims, type AccountLinkDeps, type LinkStage } from './accountLink';
import { PRACTICE_STORE, supabase, TABLES } from './config';
import { bindSignIn } from './signInBind';
import { createSerialQueue } from './serialQueue';
import { isSignInActive } from './signInActivity';

/** Where minted, unredeemed merge claims wait, as a JSON list (BOI-21). AsyncStorage: each token is single-use. */
export const PENDING_MERGE_CLAIM_KEY = 'becomingone.pending-merge-claim.v1';

/**
 * The header assert_expected_caller() reads (20260913000001): claim_anonymous_data refuses with
 * session_mismatch if the request would run for a different account than the one named.
 */
export const EXPECTED_CALLER_HEADER = 'x-goodparts-expected-uid';

/**
 * The device's one queue for the claim list: sign-in, launch redemption and sign-out settlement each
 * read, change and write it inside here, so none overwrites another's change (BOI-33).
 */
const claimStoreQueue = createSerialQueue();

async function countOwnRows(table: string): Promise<number> {
  // RLS limits the count to the caller's own rows.
  const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}

function reportable(error: unknown, stage: LinkStage): Error {
  // A PostgREST or auth error is a plain object; send a fresh Error with its code, never its body.
  if (error instanceof Error) return error;
  const code = (error as { code?: unknown } | null)?.code;
  return new Error(`merge claim ${stage} failed${typeof code === 'string' ? ` (${code})` : ''}`);
}

/** accountLink.ts wired to supabase-js, AsyncStorage, Sentry and the catalog's bind hook (BOI-21, BOI-33). */
export const accountLinkDeps: AccountLinkDeps = {
  client: {
    linkIdentity: (credentials) => {
      // Typed as id-token credentials, so auth-js' id-token overload of linkIdentity applies
      // rather than its OAuth redirect overload.
      const idToken: SignInWithIdTokenCredentials = credentials;
      return supabase.auth.linkIdentity(idToken);
    },
    signInWithIdToken: (credentials) => supabase.auth.signInWithIdToken(credentials),
    sessionUser: async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      return data.session?.user ?? null;
    },
    createMergeClaim: async () => {
      const { data, error } = await supabase.rpc('create_merge_claim');
      if (error) throw error;
      if (typeof data !== 'string' || data.length === 0) throw new Error('create_merge_claim returned no token');
      return data;
    },
    redeemMergeClaim: async (token, expectedUid) => {
      const { error } = await supabase
        .rpc('claim_anonymous_data', { p_token: token })
        .setHeader(EXPECTED_CALLER_HEADER, expectedUid);
      if (error) throw error;
    },
    // Device-mode practice data (Shanks, SAT-135) stays on the phone through any sign-in, so the
    // server holds no anonymous history to carry.
    hasAnonymousData: async () =>
      PRACTICE_STORE !== 'device' &&
      (await countOwnRows(TABLES.reflections)) + (await countOwnRows(TABLES.sessions)) > 0,
  },
  claims: {
    load: async () => parsePendingClaims(await AsyncStorage.getItem(PENDING_MERGE_CLAIM_KEY)),
    save: (claims) => AsyncStorage.setItem(PENDING_MERGE_CLAIM_KEY, JSON.stringify(claims)),
    clear: () => AsyncStorage.removeItem(PENDING_MERGE_CLAIM_KEY),
    exclusive: claimStoreQueue,
  },
  bind: (session, evidence, site) => bindSignIn(session, evidence, site),
  report: (error, stage) => {
    Sentry.captureException(reportable(error, stage), { tags: { area: 'auth', flow: 'mergeClaim', stage } });
  },
  now: () => Date.now(),
  isSignInActive: () => isSignInActive(),
  onMerged: () => bumpAccountDataVersion(),
};
