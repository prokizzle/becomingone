/**
 * The account of an app that keeps everything on the phone (goodparts-dfkb): one id, minted here
 * and kept in AsyncStorage, in the place of the Supabase anonymous session Shanks used to sign in
 * with. Practice data is keyed by that id (shanks-practice-v1:<uid>, the device practice log), so a
 * phone that still holds the old session takes over its uid once and nothing saved is lost; the
 * session itself is then dropped. Delete my data resets the id, and every account-keyed list
 * re-seeds through the subscribers. Pure: storage and the id source are injected;
 * localAccountInstance.ts wires the app's.
 */
export const LOCAL_ACCOUNT_KEY = 'account:local-id-v1';

export interface LocalAccountStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface LocalAccount {
  /** The account id, read or minted; concurrent callers share one attempt. */
  ensure(): Promise<string>;
  /** Forget the account and start a new one. Returns the new id. */
  reset(): Promise<string>;
  /** Told the id each time it is settled or replaced. */
  subscribe(listener: (uid: string | null) => void): () => void;
  /** The settled id, or null before ensure() has resolved. */
  current(): string | null;
}

/** The uid of a supabase-js session left in storage by an earlier build, or null. */
function legacyUid(raw: string | null): string | null {
  if (raw === null) return null;
  try {
    const session = JSON.parse(raw) as { user?: { id?: unknown } } | null;
    const id = session?.user?.id;
    return typeof id === 'string' && id !== '' ? id : null;
  } catch {
    return null;
  }
}

export function createLocalAccount(deps: {
  storage: LocalAccountStorage;
  newId: () => string;
  legacySessionKey: string;
}): LocalAccount {
  let uid: string | null = null;
  let inFlight: Promise<string> | null = null;
  const listeners = new Set<(uid: string | null) => void>();

  function settle(next: string): string {
    uid = next;
    for (const listener of [...listeners]) {
      try {
        listener(next);
      } catch {
        // A listener bug must not break the account.
      }
    }
    return next;
  }

  async function mint(): Promise<string> {
    const id = deps.newId();
    await deps.storage.setItem(LOCAL_ACCOUNT_KEY, id);
    return id;
  }

  async function readOrMint(): Promise<string> {
    const kept = await deps.storage.getItem(LOCAL_ACCOUNT_KEY);
    if (kept) return kept;
    const legacy = legacyUid(await deps.storage.getItem(deps.legacySessionKey));
    if (legacy) {
      await deps.storage.setItem(LOCAL_ACCOUNT_KEY, legacy);
      await deps.storage.removeItem(deps.legacySessionKey);
      return legacy;
    }
    return mint();
  }

  function share(attempt: Promise<string>): Promise<string> {
    inFlight = attempt
      .then(settle)
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  }

  return {
    ensure() {
      if (uid !== null) return Promise.resolve(uid);
      return inFlight ?? share(readOrMint());
    },
    reset() {
      return share(mint());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    current: () => uid,
  };
}
