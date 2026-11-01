// Each realtime subscription gets its own topic (BOI-33): supabase-js returns a still-leaving
// channel for a reused topic, and that channel never joins, so an account switch that re-subscribes
// straight after a teardown would hang at loading.
import type * as Reflections from './reflections';

const mockTopics: string[] = [];
const mockRemoveChannel = jest.fn(async () => 'ok');

interface MockChannel {
  on: jest.Mock<MockChannel, []>;
  subscribe: jest.Mock<void, [(status: string) => void]>;
}

function mockChannel(): MockChannel {
  const channel: MockChannel = {
    on: jest.fn(() => channel),
    subscribe: jest.fn((callback: (status: string) => void) => callback('SUBSCRIBED')),
  };
  return channel;
}

function mockSelect() {
  const rows = { data: [], error: null };
  const query = {
    order: () => query,
    limit: async () => rows,
    // biome-ignore lint/suspicious/noThenProperty: the mock is awaited like supabase-js's query builder.
    then: (resolve: (value: typeof rows) => unknown) => Promise.resolve(rows).then(resolve),
  };
  return query;
}

jest.mock('./config', () => ({
  TABLES: { reflections: 'bo_reflections', sessions: 'bo_sessions' },
  ensureSupabaseAuth: async () => 'uid-a',
  supabase: {
    channel: (topic: string) => {
      mockTopics.push(topic);
      return mockChannel();
    },
    removeChannel: () => mockRemoveChannel(),
    from: () => ({ select: () => mockSelect() }),
  },
}));

const { subscribePlayedLessons, subscribeRecentReflections, uniqueChannelTopic } =
  jest.requireActual<typeof Reflections>('./reflections');

describe('realtime channel topics (BOI-33)', () => {
  it('never reuses a topic, even straight after a teardown', async () => {
    const first = await subscribePlayedLessons(() => undefined);
    first();
    const second = await subscribePlayedLessons(() => undefined);
    second();
    const recentA = await subscribeRecentReflections(5, () => undefined);
    recentA();
    const recentB = await subscribeRecentReflections(5, () => undefined);
    recentB();
    expect(new Set(mockTopics).size).toBe(4);
    expect(mockTopics[0]).toMatch(/^bo_reflections:played:\d+$/);
    expect(mockTopics[2]).toMatch(/^bo_reflections:recent:\d+$/);
    expect(mockRemoveChannel).toHaveBeenCalledTimes(4);
  });

  it('numbers topics from one sequence', () => {
    const a = uniqueChannelTopic('t');
    const b = uniqueChannelTopic('t');
    expect(a).not.toBe(b);
  });
});
