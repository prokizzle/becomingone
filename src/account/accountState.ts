/**
 * What the account screen shows (BOI-33), read from either backend's user. Pure.
 *
 * - loading: no user yet (the anonymous bootstrap is still running, or a sign-out is between
 *   sessions).
 * - no-session: no user, and starting one failed (offline at launch, or after a sign-out). Never
 *   read from a user: useAccountState sets it when ensureAnonymousAuth rejects, so the screen can
 *   offer a retry and the sign-in buttons instead of waiting forever.
 * - anonymous: the private account every install starts with; it can sign in.
 * - linked: an Apple or Google identity is attached; it can sign out.
 */

export type LinkedProvider = 'apple' | 'google' | 'other';

export type AccountState =
  | { kind: 'loading' }
  | { kind: 'no-session' }
  | { kind: 'anonymous' }
  | { kind: 'linked'; provider: LinkedProvider };

const LOADING: AccountState = { kind: 'loading' };
export const NO_SESSION: AccountState = { kind: 'no-session' };
const ANONYMOUS: AccountState = { kind: 'anonymous' };

/** The slice of a supabase-js User this reads. */
export interface SupabaseUserLike {
  is_anonymous?: boolean;
  identities?: readonly { provider: string }[];
  app_metadata?: { provider?: string; providers?: readonly string[] };
}

/** The slice of a React Native Firebase User this reads. */
export interface FirebaseUserLike {
  isAnonymous: boolean;
  providerData: readonly { providerId: string }[];
}

function knownProvider(names: readonly string[]): LinkedProvider {
  if (names.includes('apple')) return 'apple';
  if (names.includes('google')) return 'google';
  return 'other';
}

export function describeSupabaseUser(user: SupabaseUserLike | null | undefined): AccountState {
  if (!user) return LOADING;
  if (user.is_anonymous) return ANONYMOUS;
  const fromIdentities = (user.identities ?? []).map((identity) => identity.provider);
  const fromMetadata = user.app_metadata?.providers ?? [user.app_metadata?.provider ?? ''];
  return { kind: 'linked', provider: knownProvider([...fromIdentities, ...fromMetadata]) };
}

export function describeFirebaseUser(user: FirebaseUserLike | null | undefined): AccountState {
  if (!user) return LOADING;
  if (user.isAnonymous) return ANONYMOUS;
  const ids = user.providerData.map((info) => info.providerId.replace(/\.com$/, ''));
  return { kind: 'linked', provider: knownProvider(ids) };
}

export function providerLabel(provider: LinkedProvider): string {
  if (provider === 'apple') return 'Apple';
  if (provider === 'google') return 'Google';
  return 'your account';
}
