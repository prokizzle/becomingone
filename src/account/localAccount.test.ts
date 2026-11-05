import { createLocalAccount, LOCAL_ACCOUNT_KEY } from './localAccount';

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: jest.fn(async (key: string) => map.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      map.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      map.delete(key);
    }),
  };
}

const LEGACY = 'sb-leedktubqleobkmejral-auth-token';
let n = 0;
const newId = () => `id-${++n}`;

beforeEach(() => {
  n = 0;
});

describe('the local account that replaces the Supabase anonymous session (goodparts-dfkb)', () => {
  it('mints an id on first use, keeps it, and hands concurrent callers the same one', async () => {
    const storage = memoryStorage();
    const account = createLocalAccount({ storage, newId, legacySessionKey: LEGACY });
    const [a, b] = await Promise.all([account.ensure(), account.ensure()]);
    expect(a).toBe('id-1');
    expect(b).toBe('id-1');
    expect(storage.map.get(LOCAL_ACCOUNT_KEY)).toBe('id-1');
    expect(account.current()).toBe('id-1');
    // Settled: the next call answers from memory, with no read.
    storage.getItem.mockClear();
    await expect(account.ensure()).resolves.toBe('id-1');
    expect(storage.getItem).not.toHaveBeenCalled();
  });

  it('reads the id it kept on an earlier launch', async () => {
    const account = createLocalAccount({ storage: memoryStorage({ [LOCAL_ACCOUNT_KEY]: 'kept' }), newId, legacySessionKey: LEGACY });
    await expect(account.ensure()).resolves.toBe('kept');
  });

  it('takes over the uid of a Supabase session an earlier build left, so practice data keyed by it stays, then drops that session', async () => {
    const storage = memoryStorage({ [LEGACY]: JSON.stringify({ access_token: 'x', user: { id: 'old-uid', is_anonymous: true } }) });
    const account = createLocalAccount({ storage, newId, legacySessionKey: LEGACY });
    await expect(account.ensure()).resolves.toBe('old-uid');
    expect(storage.map.get(LOCAL_ACCOUNT_KEY)).toBe('old-uid');
    expect(storage.map.has(LEGACY)).toBe(false);
  });

  it('mints a new id when the left-over session does not parse or names no user', async () => {
    const storage = memoryStorage({ [LEGACY]: 'not json' });
    await expect(createLocalAccount({ storage, newId, legacySessionKey: LEGACY }).ensure()).resolves.toBe('id-1');
    const storage2 = memoryStorage({ [LEGACY]: JSON.stringify({ user: {} }) });
    await expect(createLocalAccount({ storage: storage2, newId, legacySessionKey: LEGACY }).ensure()).resolves.toBe('id-2');
  });

  it('reset starts a new account and tells subscribers, as Delete my data needs', async () => {
    const storage = memoryStorage();
    const account = createLocalAccount({ storage, newId, legacySessionKey: LEGACY });
    const seen: (string | null)[] = [];
    const unsubscribe = account.subscribe((uid) => seen.push(uid));
    await account.ensure();
    await expect(account.reset()).resolves.toBe('id-2');
    expect(storage.map.get(LOCAL_ACCOUNT_KEY)).toBe('id-2');
    expect(seen).toEqual(['id-1', 'id-2']);
    unsubscribe();
    await account.reset();
    expect(seen).toEqual(['id-1', 'id-2']);
    expect(account.current()).toBe('id-3');
  });

  it('rejects, and forgets the attempt, when the phone cannot keep the id', async () => {
    const storage = memoryStorage();
    storage.setItem.mockRejectedValueOnce(new Error('disk'));
    const account = createLocalAccount({ storage, newId, legacySessionKey: LEGACY });
    await expect(account.ensure()).rejects.toThrow('disk');
    expect(account.current()).toBeNull();
    await expect(account.ensure()).resolves.toBe('id-2');
  });

  it('a listener that throws does not break the account', async () => {
    const account = createLocalAccount({ storage: memoryStorage(), newId, legacySessionKey: LEGACY });
    account.subscribe(() => {
      throw new Error('listener bug');
    });
    await expect(account.ensure()).resolves.toBe('id-1');
  });
});
