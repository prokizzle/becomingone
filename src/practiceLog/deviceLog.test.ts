import {
  createDevicePracticeLog as createLog,
  practiceLogKeys,
  type DevicePracticeLogDeps,
  type LogStorage,
} from './deviceLog';

// The device practice log, with a test app's keys.
const LOG_PREFIX = 'test:log-v1:';
const DEVICE_DATA_PREFIXES = [LOG_PREFIX, 'test:practice-v1:'] as const;
const { sessionKey } = practiceLogKeys(LOG_PREFIX);
const createDevicePracticeLog = (deps: Omit<DevicePracticeLogDeps, 'logPrefix' | 'clearPrefixes'>) =>
  createLog({ ...deps, logPrefix: LOG_PREFIX, clearPrefixes: DEVICE_DATA_PREFIXES });

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  const storage: LogStorage & { items: Map<string, string> } = {
    items,
    getItem: jest.fn(async (key: string) => items.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      items.set(key, value);
    }),
    getAllKeys: jest.fn(async () => [...items.keys()]),
    multiGet: jest.fn(async (keys: readonly string[]) =>
      keys.map((key) => [key, items.get(key) ?? null] as [string, string | null]),
    ),
    multiRemove: jest.fn(async (keys: readonly string[]) => {
      for (const key of keys) items.delete(key);
    }),
  };
  return storage;
}

function setup(initial: Record<string, string> = {}) {
  const storage = memoryStorage(initial);
  let clock = Date.parse('2026-10-13T08:00:00.000Z');
  const report = jest.fn();
  const log = createDevicePracticeLog({
    storage,
    now: () => {
      clock += 1000;
      return new Date(clock);
    },
    report,
  });
  return { storage, log, report };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let seq = 0;
const session = (lessonId: string, overrides: Partial<{ durationSeconds: number; completed: boolean; clientSessionId: string }> = {}) => ({
  lessonId,
  durationSeconds: 600,
  completed: true,
  clientSessionId: `client-${++seq}`,
  ...overrides,
});

describe('finished sessions are recorded once per clientSessionId', () => {
  const first = { lessonId: 'lesson-a', durationSeconds: 600, completed: true, clientSessionId: 'client-1' };

  it('stores one record per session under a device-wide key', async () => {
    const { storage, log } = setup();
    await log.recordSession(first);
    expect(sessionKey('client-1')).toBe('test:log-v1:session:client-1');
    expect(JSON.parse(storage.items.get(sessionKey('client-1'))!)).toEqual({
      clientSessionId: 'client-1',
      lessonId: 'lesson-a',
      durationSeconds: 600,
      completed: true,
      createdAt: '2026-10-13T08:00:01.000Z',
    });
  });

  it('keeps the first record when a finish is delivered again, even concurrently', async () => {
    const { storage, log } = setup();
    await Promise.all([log.recordSession(first), log.recordSession({ ...first, durationSeconds: 5 })]);
    await log.recordSession({ ...first, completed: false });
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(JSON.parse(storage.items.get(sessionKey('client-1'))!)).toMatchObject({
      durationSeconds: 600,
      completed: true,
    });
  });

  it('replaces an unreadable record for the same id, and reports it', async () => {
    const { storage, log, report } = setup({ [sessionKey('client-1')]: '{"broken"' });
    await log.recordSession({ ...first, completed: false, durationSeconds: 59.6 });
    expect(JSON.parse(storage.items.get(sessionKey('client-1'))!)).toMatchObject({
      completed: false,
      durationSeconds: 60,
    });
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('refuses a session without an id, with an impossible duration or no completed flag', async () => {
    const { storage, log } = setup();
    await expect(log.recordSession({ ...first, clientSessionId: '' })).rejects.toThrow();
    await expect(log.recordSession({ ...first, lessonId: '' })).rejects.toThrow();
    await expect(log.recordSession({ ...first, durationSeconds: -1 })).rejects.toThrow();
    await expect(log.recordSession({ ...first, durationSeconds: Number.NaN })).rejects.toThrow();
    await expect(log.recordSession({ ...first, completed: undefined as unknown as boolean })).rejects.toThrow();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('still records the next session after a failed write', async () => {
    const { storage, log } = setup();
    (storage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
    await expect(log.recordSession(first)).rejects.toThrow('disk full');
    await log.recordSession(first);
    expect(storage.items.has(sessionKey('client-1'))).toBe(true);
  });
});

describe('recent sessions', () => {
  it('subscribeRecentSessions returns newest first and at most limit', async () => {
    const { log } = setup();
    await log.recordSession(session('lesson-a', { clientSessionId: 'c1' }));
    await log.recordSession(session('lesson-b', { clientSessionId: 'c2' }));
    await log.recordSession(session('lesson-c', { clientSessionId: 'c3', completed: false }));
    const onChange = jest.fn();
    const unsubscribe = log.subscribeRecentSessions(2, onChange);
    await flush();
    expect(onChange.mock.calls[0][0].map((s: { lessonId: string }) => s.lessonId)).toEqual(['lesson-c', 'lesson-b']);
    expect(onChange.mock.calls[0][0][0]).toEqual({
      clientSessionId: 'c3',
      lessonId: 'lesson-c',
      durationSeconds: 600,
      completed: false,
      createdAt: '2026-10-13T08:00:03.000Z',
    });

    await log.recordSession(session('lesson-d', { clientSessionId: 'c4' }));
    await flush();
    expect(onChange.mock.calls.at(-1)![0].map((s: { lessonId: string }) => s.lessonId)).toEqual(['lesson-d', 'lesson-c']);

    unsubscribe();
    const calls = onChange.mock.calls.length;
    await log.recordSession(session('lesson-e'));
    await flush();
    expect(onChange).toHaveBeenCalledTimes(calls);
  });

  it('lists every session when the limit is Infinity', async () => {
    const { log } = setup();
    for (const id of ['a', 'b', 'c']) await log.recordSession(session(id));
    const onChange = jest.fn();
    log.subscribeRecentSessions(Number.POSITIVE_INFINITY, onChange);
    await flush();
    expect(onChange.mock.calls[0][0]).toHaveLength(3);
  });

  it('orders sessions recorded in the same millisecond by id, so the list is stable', async () => {
    const same = (id: string) =>
      JSON.stringify({ clientSessionId: id, lessonId: 'l', durationSeconds: 1, completed: true, createdAt: '2026-10-13T08:00:00.000Z' });
    const { log } = setup({ [sessionKey('a')]: same('a'), [sessionKey('c')]: same('c'), [sessionKey('b')]: same('b') });
    const onChange = jest.fn();
    log.subscribeRecentSessions(5, onChange);
    await flush();
    expect(onChange.mock.calls[0][0].map((s: { clientSessionId: string }) => s.clientSessionId)).toEqual(['c', 'b', 'a']);
  });
});

describe('finished lessons come from the completed sessions on this phone', () => {
  it('subscribeFinishedLessons includes a lesson after a completed session and not after an incomplete one', async () => {
    const { log } = setup();
    const onChange = jest.fn();
    log.subscribeFinishedLessons(onChange);
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(new Set());

    await log.recordSession(session('lesson-a', { completed: false }));
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(new Set());

    await log.recordSession(session('lesson-b'));
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-b']));
  });

  it('does not emit again for a finish delivered twice', async () => {
    const { log } = setup();
    const onChange = jest.fn();
    await log.recordSession(session('lesson-a', { clientSessionId: 'c1' }));
    log.subscribeFinishedLessons(onChange);
    await flush();
    onChange.mockClear();
    await log.recordSession(session('lesson-a', { clientSessionId: 'c1' }));
    await flush();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('skips a session record removed between listing and reading it', async () => {
    const { storage, log, report } = setup();
    await log.recordSession(session('lesson-a', { clientSessionId: 'c1' }));
    (storage.multiGet as jest.Mock).mockResolvedValueOnce([[sessionKey('c1'), null]]);
    const onChange = jest.fn();
    log.subscribeFinishedLessons(onChange);
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(new Set());
    expect(report).not.toHaveBeenCalled();
  });

  it('emits a session that lands while the first load is still reading', async () => {
    const { storage, log } = setup();
    let release!: () => void;
    (storage.getAllKeys as jest.Mock).mockImplementationOnce(() => {
      const snapshot = [...storage.items.keys()];
      return new Promise((resolve) => {
        release = () => resolve(snapshot);
      });
    });
    const onChange = jest.fn();
    log.subscribeFinishedLessons(onChange);
    await log.recordSession(session('lesson-a'));
    release();
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-a']));
  });
});

describe('refreshes', () => {
  it('drops a refresh that lands after unsubscribing, or behind a newer one', async () => {
    const { storage, log } = setup();
    const onChange = jest.fn();
    const unsubscribe = log.subscribeFinishedLessons(onChange);
    await flush();
    let release!: () => void;
    (storage.multiGet as jest.Mock).mockImplementationOnce(
      (keys: readonly string[]) =>
        new Promise((resolve) => {
          release = () => resolve(keys.map((k) => [k, storage.items.get(k) ?? null]));
        }),
    );
    await log.recordSession(session('lesson-a'));
    await flush();
    await log.recordSession(session('lesson-b'));
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-a', 'lesson-b']));
    const calls = onChange.mock.calls.length;
    release();
    await flush();
    expect(onChange).toHaveBeenCalledTimes(calls);
    unsubscribe();
  });

  it('reports a failed first load and retries it', async () => {
    const { storage, log, report } = setup();
    await log.recordSession(session('lesson-a'));
    (storage.getAllKeys as jest.Mock).mockRejectedValueOnce(new Error('unreadable'));
    const onChange = jest.fn();
    log.subscribeFinishedLessons(onChange);
    await flush();
    expect(report).toHaveBeenCalledWith(new Error('unreadable'));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-a']));
  });

  it('retries when the newest refresh fails, so an older list does not stay showing', async () => {
    const { storage, log, report } = setup();
    const onChange = jest.fn();
    const unsubscribe = log.subscribeFinishedLessons(onChange);
    await flush();
    let release!: () => void;
    (storage.multiGet as jest.Mock).mockImplementationOnce(
      (keys: readonly string[]) =>
        new Promise((resolve) => {
          release = () => resolve(keys.map((k) => [k, storage.items.get(k) ?? null]));
        }),
    );
    await log.recordSession(session('lesson-a'));
    await flush();
    (storage.getAllKeys as jest.Mock).mockRejectedValueOnce(new Error('unreadable'));
    await log.recordSession(session('lesson-b'));
    await flush();
    release();
    await flush();
    expect(report).toHaveBeenCalledWith(new Error('unreadable'));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-a', 'lesson-b']));
    unsubscribe();
  });

  it('reports a non-Error failure with a generic message', async () => {
    const { storage, log, report } = setup();
    const onChange = jest.fn();
    log.subscribeFinishedLessons(onChange);
    await flush();
    (storage.getAllKeys as jest.Mock).mockRejectedValueOnce('not an error');
    await log.recordSession(session('lesson-a'));
    await flush();
    expect(report).toHaveBeenCalledWith(new Error('Practice log refresh failed'));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-a']));
  });

  it('keeps the last list, and stops retrying, when the storage keeps failing', async () => {
    const { storage, log, report } = setup();
    const onChange = jest.fn();
    log.subscribeFinishedLessons(onChange);
    await flush();
    (storage.getAllKeys as jest.Mock).mockRejectedValue(new Error('unreadable'));
    await log.recordSession(session('lesson-a'));
    await flush();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledTimes(3);
  });

  it('does not retry a refresh that failed after unsubscribing', async () => {
    const { storage, log, report } = setup();
    const onChange = jest.fn();
    const unsubscribe = log.subscribeFinishedLessons(onChange);
    await flush();
    let fail!: () => void;
    (storage.getAllKeys as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          fail = () => reject(new Error('unreadable'));
        }),
    );
    await log.recordSession(session('lesson-a'));
    unsubscribe();
    fail();
    await flush();
    expect(report).toHaveBeenCalledTimes(1);
    expect(storage.getAllKeys).toHaveBeenCalledTimes(2);
  });
});

describe('a corrupt record is skipped and reported, never crashing the list', () => {
  const good = { clientSessionId: 'good', lessonId: 'lesson-a', durationSeconds: 60, completed: true, createdAt: '2026-10-12T08:00:00.000Z' };
  const corrupt: Record<string, string> = {
    [sessionKey('not-json')]: '{',
    [sessionKey('null')]: 'null',
    [sessionKey('wrong-id')]: JSON.stringify({ ...good, clientSessionId: 'other' }),
    [sessionKey('no-lesson')]: JSON.stringify({ ...good, clientSessionId: 'no-lesson', lessonId: '' }),
    [sessionKey('bad-duration')]: JSON.stringify({ ...good, clientSessionId: 'bad-duration', durationSeconds: 1.5 }),
    [sessionKey('bad-completed')]: JSON.stringify({ ...good, clientSessionId: 'bad-completed', completed: 'yes' }),
    [sessionKey('bad-date')]: JSON.stringify({ ...good, clientSessionId: 'bad-date', createdAt: 'yesterday' }),
  };

  it('lists only the readable sessions and reports each unreadable one without its content', async () => {
    const { log, report } = setup({ ...corrupt, [sessionKey('good')]: JSON.stringify(good), other: 'x' });
    const onChange = jest.fn();
    log.subscribeRecentSessions(10, onChange);
    await flush();
    expect(onChange.mock.calls[0][0].map((s: { clientSessionId: string }) => s.clientSessionId)).toEqual(['good']);
    expect(report).toHaveBeenCalledTimes(Object.keys(corrupt).length);
    for (const [error] of report.mock.calls) {
      expect(error).toBeInstanceOf(Error);
      expect(String(error.message)).not.toMatch(/lesson-a/);
    }
  });
});

describe('deleting practice data on this phone', () => {
  it('removes every key under the clear prefixes, and nothing else, and tells subscribers', async () => {
    const { storage, log } = setup({
      'test:practice-v1:x': '{}',
      'other-app:key': 'kept',
    });
    await log.recordSession(session('lesson-a'));
    const finished = jest.fn();
    const recent = jest.fn();
    log.subscribeFinishedLessons(finished);
    log.subscribeRecentSessions(5, recent);
    await flush();

    await log.clearAll();
    await flush();

    expect([...storage.items.keys()]).toEqual(['other-app:key']);
    expect(finished).toHaveBeenLastCalledWith(new Set());
    expect(recent).toHaveBeenLastCalledWith([]);
  });

  it('fails when the phone storage refuses the delete', async () => {
    const { storage, log } = setup({ 'test:practice-v1:x': '{}' });
    (storage.multiRemove as jest.Mock).mockRejectedValueOnce(new Error('locked'));
    await expect(log.clearAll()).rejects.toThrow('locked');
  });
});
