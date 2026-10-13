// The practice-log switch (SAT-135): Shanks keeps reflections and session history on the device, so
// in device mode no reflection or session read or write may reach Supabase. BecomingOne stays on
// its Supabase tables, with the same calls as before the switch.
import type * as Router from './router';
import type * as Store from './store';
import type { PracticeReflectionInput, PracticeSessionInput } from './store';
import type { ReflectionRecord } from '../firebase/reflections';

let mockPracticeStore: 'device' | 'supabase' = 'supabase';
const mockCalls: string[] = [];
const mockEnsureAuth = jest.fn(async () => 'uid-a');

function mockQuery(table: string) {
  const rows = { data: [{ id: 'row-1', lesson_id: 'lesson-1', body: 'b', moods: [], created_at: null }], error: null };
  // Awaitable like a PostgREST builder, without a hand-written `then`.
  const query: Promise<typeof rows> = Object.assign(Promise.resolve(rows), {
    insert: (row: unknown) => {
      mockCalls.push(`insert ${table} ${JSON.stringify(row)}`);
      return query;
    },
    upsert: (row: unknown, options: unknown) => {
      mockCalls.push(`upsert ${table} ${JSON.stringify(row)} ${JSON.stringify(options)}`);
      return Promise.resolve({ error: null });
    },
    select: (columns: string) => {
      mockCalls.push(`select ${table} ${columns}`);
      return query;
    },
    single: async () => ({ data: { id: 'server-id' }, error: null }),
    order: () => query,
    limit: async () => rows,
  });
  return query;
}

function mockChannel(topic: string) {
  mockCalls.push(`channel ${topic}`);
  const channel = {
    on: () => channel,
    subscribe: (callback: (status: string) => void) => callback('SUBSCRIBED'),
  };
  return channel;
}

jest.mock('../supabase/config', () => ({
  TABLES: { reflections: 'reflections', sessions: 'meditation_sessions' },
  ensureSupabaseAuth: () => mockEnsureAuth(),
  get PRACTICE_STORE() {
    return mockPracticeStore;
  },
  supabase: {
    from: (table: string) => mockQuery(table),
    channel: (topic: string) => mockChannel(topic),
    removeChannel: async () => 'ok',
  },
}));

const router = jest.requireActual<typeof Router>('./router');
const { setPracticeLogStore } = jest.requireActual<typeof Store>('./store');

function fakeStore() {
  return {
    saveReflection: jest.fn(async (_input: PracticeReflectionInput) => 'device-id'),
    recordSession: jest.fn(async (_input: PracticeSessionInput) => undefined),
    subscribePlayedLessons: jest.fn(async (onChange: (ids: ReadonlySet<string>) => void) => {
      onChange(new Set(['lesson-1']));
      return () => undefined;
    }),
    subscribeRecentReflections: jest.fn(async (_limit: number, onChange: (r: readonly ReflectionRecord[]) => void) => {
      onChange([]);
      return () => undefined;
    }),
  };
}

const reflection = { lessonId: 'lesson-1', body: 'noticed my breath', moods: [] };
const session = { lessonId: 'lesson-1', durationSeconds: 600, clientSessionId: 'client-session-1' };

beforeEach(() => {
  mockCalls.length = 0;
  mockEnsureAuth.mockClear();
  mockPracticeStore = 'supabase';
  setPracticeLogStore(null);
});

describe('device mode (Shanks, SAT-135)', () => {
  beforeEach(() => {
    mockPracticeStore = 'device';
  });

  it('sends every practice read and write to the registered store, and none to Supabase', async () => {
    const store = fakeStore();
    setPracticeLogStore(store);
    const played = jest.fn();
    const recent = jest.fn();

    await expect(router.saveReflection(reflection)).resolves.toBe('device-id');
    await router.recordSession(session);
    (await router.subscribePlayedLessons(played))();
    (await router.subscribeRecentReflections(3, recent))();

    expect(store.saveReflection).toHaveBeenCalledWith(reflection);
    expect(store.recordSession).toHaveBeenCalledWith(session);
    expect(store.subscribeRecentReflections).toHaveBeenCalledWith(3, recent);
    expect(played).toHaveBeenCalledWith(new Set(['lesson-1']));
    expect(mockCalls).toEqual([]);
    expect(mockEnsureAuth).not.toHaveBeenCalled();
  });

  it('rejects, rather than falling back to Supabase, when no store is registered', async () => {
    await expect(router.saveReflection(reflection)).rejects.toThrow('No practice log store is registered');
    await expect(router.recordSession(session)).rejects.toThrow('No practice log store is registered');
    await expect(router.subscribePlayedLessons(jest.fn())).rejects.toThrow('No practice log store is registered');
    await expect(router.subscribeRecentReflections(5, jest.fn())).rejects.toThrow(
      'No practice log store is registered',
    );
    expect(mockCalls).toEqual([]);
  });
});

describe('supabase mode (BecomingOne, unchanged)', () => {
  it('writes and reads the Supabase tables exactly as before, ignoring any registered store', async () => {
    const store = fakeStore();
    setPracticeLogStore(store);

    await expect(router.saveReflection(reflection)).resolves.toBe('server-id');
    await router.recordSession(session);
    (await router.subscribePlayedLessons(jest.fn()))();
    (await router.subscribeRecentReflections(5, jest.fn()))();

    expect(mockCalls).toEqual([
      'insert reflections {"lesson_id":"lesson-1","body":"noticed my breath","moods":[]}',
      'select reflections id',
      'upsert meditation_sessions {"lesson_id":"lesson-1","duration_seconds":600,"completed":true,"client_session_id":"client-session-1"} {"onConflict":"user_id,client_session_id","ignoreDuplicates":true}',
      expect.stringMatching(/^channel reflections:played:\d+$/),
      'select reflections lesson_id',
      expect.stringMatching(/^channel reflections:recent:\d+$/),
      'select reflections id,lesson_id,body,moods,created_at',
    ]);
    expect(store.saveReflection).not.toHaveBeenCalled();
    expect(store.recordSession).not.toHaveBeenCalled();
    expect(store.subscribePlayedLessons).not.toHaveBeenCalled();
    expect(store.subscribeRecentReflections).not.toHaveBeenCalled();
  });

  it('treats a build with no practice-store flag as Supabase', async () => {
    mockPracticeStore = undefined as unknown as 'supabase';
    await expect(router.saveReflection(reflection)).resolves.toBe('server-id');
    expect(mockCalls[0]).toMatch(/^insert reflections /);
  });
});
