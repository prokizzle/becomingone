import {
  createDevicePracticeLog as createLog,
  practiceLogKeys,
  type DevicePracticeLogDeps,
  type LogStorage,
} from './deviceLog';

// The shared device log (SAT-135, BOI-42), ported from Shanks' tests with a test app's keys.
const LOG_PREFIX = 'test-log-v1:';
const DEVICE_DATA_PREFIXES = [LOG_PREFIX, 'test-practice-v1:', 'test-session-length-v1:'] as const;
const { reflectionKey, sessionKey } = practiceLogKeys(LOG_PREFIX);
const createDevicePracticeLog = (deps: Omit<DevicePracticeLogDeps, 'logPrefix' | 'clearPrefixes' | 'appName'>) =>
  createLog({ ...deps, logPrefix: LOG_PREFIX, clearPrefixes: DEVICE_DATA_PREFIXES, appName: 'Test' });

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
  let seq = 0;
  let clock = Date.parse('2026-10-13T08:00:00.000Z');
  const report = jest.fn();
  const log = createDevicePracticeLog({
    storage,
    newId: () => `id-${++seq}`,
    now: () => {
      clock += 1000;
      return new Date(clock);
    },
    report,
  });
  return { storage, log, report };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const reflection = (lessonId: string, body = 'I noticed my breath.') => ({
  lessonId,
  body,
  moods: [] as string[],
});

describe('reflections stay on this phone (SAT-135)', () => {
  it('stores one record per reflection under a device-wide key and returns its id', async () => {
    const { storage, log } = setup();
    const id = await log.saveReflection(reflection('lesson-a'));
    expect(id).toBe('id-1');
    expect(reflectionKey('id-1')).toBe('test-log-v1:reflection:id-1');
    expect(JSON.parse(storage.items.get('test-log-v1:reflection:id-1')!)).toEqual({
      id: 'id-1',
      lessonId: 'lesson-a',
      body: 'I noticed my breath.',
      moods: [],
      createdAt: '2026-10-13T08:00:01.000Z',
    });
  });

  it('refuses a reflection with no lesson or an oversized body, writing nothing', async () => {
    const { storage, log } = setup();
    await expect(log.saveReflection(reflection(''))).rejects.toThrow();
    await expect(log.saveReflection(reflection('lesson-a', 'x'.repeat(50_001)))).rejects.toThrow();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('fails the save when the write fails, so the screen keeps the words', async () => {
    const { storage, log } = setup();
    (storage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
    await expect(log.saveReflection(reflection('lesson-a'))).rejects.toThrow('disk full');
  });
});

describe('the played set comes from the reflections on this phone', () => {
  it('seeds with every reflected lesson and updates on each new save', async () => {
    const { log } = setup();
    await log.saveReflection(reflection('lesson-a'));
    const onChange = jest.fn();
    const unsubscribe = await log.subscribePlayedLessons(onChange);
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-a']));

    await log.saveReflection(reflection('lesson-b'));
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-a', 'lesson-b']));

    unsubscribe();
    const calls = onChange.mock.calls.length;
    await log.saveReflection(reflection('lesson-c'));
    await flush();
    expect(onChange).toHaveBeenCalledTimes(calls);
  });

  it('drops a refresh that lands after unsubscribing, or behind a newer one', async () => {
    const { storage, log } = setup();
    const onChange = jest.fn();
    const unsubscribe = await log.subscribePlayedLessons(onChange);
    let release!: () => void;
    (storage.multiGet as jest.Mock).mockImplementationOnce(
      (keys: readonly string[]) =>
        new Promise((resolve) => {
          release = () => resolve(keys.map((k) => [k, storage.items.get(k) ?? null]));
        }),
    );
    await log.saveReflection(reflection('lesson-a'));
    await flush();
    await log.saveReflection(reflection('lesson-b'));
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-a', 'lesson-b']));
    const calls = onChange.mock.calls.length;
    release();
    await flush();
    expect(onChange).toHaveBeenCalledTimes(calls);
    unsubscribe();
  });

  it('rejects the subscription when the phone storage cannot be read', async () => {
    const { storage, log } = setup();
    (storage.getAllKeys as jest.Mock).mockRejectedValueOnce(new Error('unreadable'));
    await expect(log.subscribePlayedLessons(jest.fn())).rejects.toThrow('unreadable');
  });

  it('emits a save that lands while the first load is still reading', async () => {
    const { storage, log } = setup();
    let release!: () => void;
    (storage.getAllKeys as jest.Mock).mockImplementationOnce(() => {
      const snapshot = [...storage.items.keys()];
      return new Promise((resolve) => {
        release = () => resolve(snapshot);
      });
    });
    const onChange = jest.fn();
    const subscribed = log.subscribePlayedLessons(onChange);
    await log.saveReflection(reflection('lesson-a'));
    release();
    await subscribed;
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-a']));
  });

  it('retries when the newest refresh fails, so an older list does not stay showing', async () => {
    const { storage, log, report } = setup();
    const onChange = jest.fn();
    const unsubscribe = await log.subscribePlayedLessons(onChange);
    let release!: () => void;
    (storage.multiGet as jest.Mock).mockImplementationOnce(
      (keys: readonly string[]) =>
        new Promise((resolve) => {
          release = () => resolve(keys.map((k) => [k, storage.items.get(k) ?? null]));
        }),
    );
    await log.saveReflection(reflection('lesson-a'));
    await flush();
    (storage.getAllKeys as jest.Mock).mockRejectedValueOnce(new Error('unreadable'));
    await log.saveReflection(reflection('lesson-b'));
    await flush();
    release();
    await flush();
    expect(report).toHaveBeenCalledWith(new Error('unreadable'));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-a', 'lesson-b']));
    unsubscribe();
  });

  it('reports a failed refresh, then shows the save once a retry reads it', async () => {
    const { storage, log, report } = setup();
    const onChange = jest.fn();
    await log.subscribePlayedLessons(onChange);
    (storage.getAllKeys as jest.Mock).mockRejectedValueOnce('not an error');
    await log.saveReflection(reflection('lesson-a'));
    await flush();
    expect(report).toHaveBeenCalledWith(new Error('Practice log refresh failed'));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['lesson-a']));
  });

  it('keeps the last list, and stops retrying, when the storage keeps failing', async () => {
    const { storage, log, report } = setup();
    const onChange = jest.fn();
    await log.subscribePlayedLessons(onChange);
    (storage.getAllKeys as jest.Mock).mockRejectedValue(new Error('unreadable'));
    await log.saveReflection(reflection('lesson-a'));
    await flush();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledTimes(3);
  });

  it('does not retry a refresh that failed after unsubscribing', async () => {
    const { storage, log, report } = setup();
    const onChange = jest.fn();
    const unsubscribe = await log.subscribePlayedLessons(onChange);
    let fail!: () => void;
    (storage.getAllKeys as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          fail = () => reject(new Error('unreadable'));
        }),
    );
    await log.saveReflection(reflection('lesson-a'));
    unsubscribe();
    fail();
    await flush();
    expect(report).toHaveBeenCalledTimes(1);
    expect(storage.getAllKeys).toHaveBeenCalledTimes(2);
  });
});

describe('recent reflections, newest first', () => {
  it('lists the newest `limit` reflections with a readable date, and follows new saves', async () => {
    const { log } = setup();
    await log.saveReflection(reflection('lesson-a', 'first'));
    await log.saveReflection(reflection('lesson-b', 'second'));
    await log.saveReflection(reflection('lesson-c', 'third'));
    const onChange = jest.fn();
    await log.subscribeRecentReflections(2, onChange);
    const first = onChange.mock.calls[0][0];
    expect(first.map((r: { body: string }) => r.body)).toEqual(['third', 'second']);
    expect(first[0].createdAt.toDate().toISOString()).toBe('2026-10-13T08:00:03.000Z');
    expect(first[0]).toMatchObject({ id: 'id-3', lessonId: 'lesson-c', moods: [] });

    await log.saveReflection(reflection('lesson-d', 'fourth'));
    await flush();
    const latest = onChange.mock.calls.at(-1)![0];
    expect(latest.map((r: { body: string }) => r.body)).toEqual(['fourth', 'third']);
  });

  it('orders reflections saved in the same millisecond by id, so the list is stable', async () => {
    const same = JSON.stringify({ lessonId: 'l', body: 'b', moods: [], createdAt: '2026-10-13T08:00:00.000Z' });
    const { log } = setup({
      [reflectionKey('a')]: same.replace('{', '{"id":"a",'),
      [reflectionKey('c')]: same.replace('{', '{"id":"c",'),
      [reflectionKey('b')]: same.replace('{', '{"id":"b",'),
    });
    const onChange = jest.fn();
    await log.subscribeRecentReflections(5, onChange);
    expect(onChange.mock.calls[0][0].map((r: { id: string }) => r.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('a corrupt record is skipped and reported, never crashing the list', () => {
  const good = {
    id: 'good',
    lessonId: 'lesson-a',
    body: 'fine',
    moods: ['calm'],
    createdAt: '2026-10-12T08:00:00.000Z',
  };
  const corrupt: Record<string, string> = {
    [reflectionKey('not-json')]: '{',
    [reflectionKey('null')]: 'null',
    [reflectionKey('wrong-id')]: JSON.stringify({ ...good, id: 'other' }),
    [reflectionKey('no-lesson')]: JSON.stringify({ ...good, id: 'no-lesson', lessonId: '' }),
    [reflectionKey('bad-body')]: JSON.stringify({ ...good, id: 'bad-body', body: 7 }),
    [reflectionKey('bad-moods')]: JSON.stringify({ ...good, id: 'bad-moods', moods: [1] }),
    [reflectionKey('moods-object')]: JSON.stringify({ ...good, id: 'moods-object', moods: {} }),
    [reflectionKey('bad-date')]: JSON.stringify({ ...good, id: 'bad-date', createdAt: 'yesterday' }),
  };

  it('lists only the readable reflections and reports each unreadable one without its content', async () => {
    const { log, report } = setup({ ...corrupt, [reflectionKey('good')]: JSON.stringify(good), other: 'x' });
    const onChange = jest.fn();
    await log.subscribeRecentReflections(10, onChange);
    expect(onChange.mock.calls[0][0].map((r: { id: string }) => r.id)).toEqual(['good']);
    expect(report).toHaveBeenCalledTimes(Object.keys(corrupt).length);
    for (const [error] of report.mock.calls) {
      expect(error).toBeInstanceOf(Error);
      expect(String(error.message)).not.toMatch(/fine|lesson-a/);
    }
  });

  it('ignores a key that vanished between listing and reading', async () => {
    const { storage, log, report } = setup({ [reflectionKey('gone')]: JSON.stringify(good) });
    (storage.multiGet as jest.Mock).mockResolvedValueOnce([[reflectionKey('gone'), null]]);
    const onChange = jest.fn();
    await log.subscribePlayedLessons(onChange);
    expect(onChange).toHaveBeenCalledWith(new Set());
    expect(report).not.toHaveBeenCalled();
  });
});

describe('finished sessions are recorded once per clientSessionId', () => {
  const session = { lessonId: 'lesson-a', durationSeconds: 600, clientSessionId: 'client-1' };

  it('stores the session the way recordSession sent it to the server', async () => {
    const { storage, log } = setup();
    await log.recordSession(session);
    expect(sessionKey('client-1')).toBe('test-log-v1:session:client-1');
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
    await Promise.all([log.recordSession(session), log.recordSession({ ...session, durationSeconds: 5 })]);
    await log.recordSession({ ...session, completed: false });
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(JSON.parse(storage.items.get(sessionKey('client-1'))!)).toMatchObject({
      durationSeconds: 600,
      completed: true,
    });
  });

  it('replaces an unreadable record for the same id, and reports it', async () => {
    const { storage, log, report } = setup({ [sessionKey('client-1')]: '{"broken"' });
    await log.recordSession({ ...session, completed: false, durationSeconds: 59.6 });
    expect(JSON.parse(storage.items.get(sessionKey('client-1'))!)).toMatchObject({
      completed: false,
      durationSeconds: 60,
    });
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('refuses a session without an id or with an impossible duration', async () => {
    const { storage, log } = setup();
    await expect(log.recordSession({ ...session, clientSessionId: '' })).rejects.toThrow();
    await expect(log.recordSession({ ...session, lessonId: '' })).rejects.toThrow();
    await expect(log.recordSession({ ...session, durationSeconds: -1 })).rejects.toThrow();
    await expect(log.recordSession({ ...session, durationSeconds: Number.NaN })).rejects.toThrow();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('records sessions without touching the played set: a reflection marks a lesson done', async () => {
    const { log } = setup();
    await log.recordSession(session);
    const onChange = jest.fn();
    await log.subscribePlayedLessons(onChange);
    expect(onChange).toHaveBeenCalledWith(new Set());
  });

  it('still records the next session after a failed write', async () => {
    const { storage, log } = setup();
    (storage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
    await expect(log.recordSession(session)).rejects.toThrow('disk full');
    await log.recordSession(session);
    expect(storage.items.has(sessionKey('client-1'))).toBe(true);
  });
});

describe('finished lessons come from the completed sessions on this phone (SAT-147)', () => {
  it('emits the lesson ids with a completed session, then again when a new one is recorded', async () => {
    const { log } = setup();
    await log.recordSession({ lessonId: 'talk-a', durationSeconds: 300, clientSessionId: 'c1' });
    await log.recordSession({ lessonId: 'talk-b', durationSeconds: 30, clientSessionId: 'c2', completed: false });
    const onChange = jest.fn();
    await log.subscribeFinishedLessons(onChange);
    expect(onChange).toHaveBeenLastCalledWith(new Set(['talk-a']));
    await log.recordSession({ lessonId: 'talk-c', durationSeconds: 300, clientSessionId: 'c3' });
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(new Set(['talk-a', 'talk-c']));
  });

  it('does not emit again for a finish delivered twice', async () => {
    const { log } = setup();
    const onChange = jest.fn();
    await log.recordSession({ lessonId: 'talk-a', durationSeconds: 300, clientSessionId: 'c1' });
    await log.subscribeFinishedLessons(onChange);
    onChange.mockClear();
    await log.recordSession({ lessonId: 'talk-a', durationSeconds: 300, clientSessionId: 'c1' });
    await flush();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('skips a session record removed between listing and reading it', async () => {
    const { storage, log, report } = setup();
    await log.recordSession({ lessonId: 'talk-a', durationSeconds: 300, clientSessionId: 'c1' });
    (storage.multiGet as jest.Mock).mockResolvedValueOnce([[sessionKey('c1'), null]]);
    const onChange = jest.fn();
    await log.subscribeFinishedLessons(onChange);
    expect(onChange).toHaveBeenLastCalledWith(new Set());
    expect(report).not.toHaveBeenCalled();
  });

  it('skips and reports an unreadable session record, and empties after clearAll', async () => {
    const { log, report } = setup({ [sessionKey('bad')]: 'not json' });
    await log.recordSession({ lessonId: 'talk-a', durationSeconds: 300, clientSessionId: 'c1' });
    const onChange = jest.fn();
    await log.subscribeFinishedLessons(onChange);
    expect(onChange).toHaveBeenLastCalledWith(new Set(['talk-a']));
    expect(report).toHaveBeenCalledTimes(1);
    await log.clearAll();
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(new Set());
  });
});

describe('deleting practice data on this phone', () => {
  it('removes every practice log record, practice doc and session-length choice, and nothing else', async () => {
    const { storage, log } = setup({
      'test-practice-v1:uid-a': '{}',
      'test-practice-v1:uid-b': '{}',
      'test-session-length-v1:uid-a#0': '15',
      'becomingone.pending-merge-claim.v1': '[]',
      'sb-auth-token': 'session',
    });
    await log.saveReflection(reflection('lesson-a'));
    await log.recordSession({ lessonId: 'lesson-a', durationSeconds: 60, clientSessionId: 'c' });
    const played = jest.fn();
    const recent = jest.fn();
    await log.subscribePlayedLessons(played);
    await log.subscribeRecentReflections(5, recent);

    await log.clearAll();
    await flush();

    expect([...storage.items.keys()].sort()).toEqual(['becomingone.pending-merge-claim.v1', 'sb-auth-token']);
    expect(played).toHaveBeenLastCalledWith(new Set());
    expect(recent).toHaveBeenLastCalledWith([]);
    expect(DEVICE_DATA_PREFIXES).toEqual(['test-log-v1:', 'test-practice-v1:', 'test-session-length-v1:']);
  });

  it('fails when the phone storage refuses the delete', async () => {
    const { storage, log } = setup({ 'test-practice-v1:uid-a': '{}' });
    (storage.multiRemove as jest.Mock).mockRejectedValueOnce(new Error('locked'));
    await expect(log.clearAll()).rejects.toThrow('locked');
  });
});
