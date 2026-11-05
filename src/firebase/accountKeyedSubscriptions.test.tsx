// The played set and recent reflections follow the signed-in account (BOI-33): a new uid rebuilds
// the subscription, and null (between accounts) holds it at loading.
import React from 'react';
import { Text } from 'react-native';
import { act } from 'react-test-renderer';

import { allText, render } from '../testing/render.testutil';
import type * as Played from './usePlayedLessonIds';
import type * as Recent from './useRecentReflections';

const mockUnsubscribes: jest.Mock[] = [];
const mockSubscribePlayed = jest.fn(async (onChange: (played: ReadonlySet<string>) => void) => {
  onChange(new Set([`lesson-${mockSubscribePlayed.mock.calls.length}`]));
  const unsubscribe = jest.fn();
  mockUnsubscribes.push(unsubscribe);
  return unsubscribe;
});
const mockSubscribeRecent = jest.fn(async (_limit: number, onChange: (records: { id: string }[]) => void) => {
  onChange([{ id: `reflection-${mockSubscribeRecent.mock.calls.length}` }]);
  const unsubscribe = jest.fn();
  mockUnsubscribes.push(unsubscribe);
  return unsubscribe;
});

jest.mock('../supabase/config', () => ({ USE_SUPABASE: true, USE_FIREBASE_CATALOG: false, CATALOG_SOURCE: 'supabase' }));
jest.mock('../supabase/reflections', () => ({
  subscribePlayedLessons: (onChange: (played: ReadonlySet<string>) => void) => mockSubscribePlayed(onChange),
  subscribeRecentReflections: (limit: number, onChange: (records: { id: string }[]) => void) =>
    mockSubscribeRecent(limit, onChange),
}));
jest.mock('./auth', () => ({ ensureAnonymousAuth: jest.fn() }));
jest.mock('@react-native-firebase/firestore', () => ({}));

const { usePlayedLessonIds } = jest.requireActual<typeof Played>('./usePlayedLessonIds');
const { useRecentReflections } = jest.requireActual<typeof Recent>('./useRecentReflections');

/** Every render, as `<accountKey>=<shown>`: what the hook returned on the render that used that key. */
const renders: string[] = [];

function PlayedProbe({ accountKey }: { accountKey?: string | null }) {
  const result = usePlayedLessonIds(accountKey);
  const shown = result.status === 'ready' ? [...result.data].join(',') : result.status;
  renders.push(`${String(accountKey)}=${shown}`);
  return <Text>{shown}</Text>;
}

function RecentProbe({ accountKey }: { accountKey?: string | null }) {
  const result = useRecentReflections(5, accountKey);
  const shown = result.status === 'ready' ? result.data.map((r) => r.id).join(',') : result.status;
  renders.push(`${String(accountKey)}=${shown}`);
  return <Text>{shown}</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUnsubscribes.length = 0;
  renders.length = 0;
});

describe('usePlayedLessonIds accountKey (BOI-33)', () => {
  it('rebuilds the subscription when the account changes and holds at loading between accounts', async () => {
    const screen = await render(<PlayedProbe accountKey="anon-uid" />);
    expect(allText(screen)).toBe('lesson-1');
    await act(async () => {
      screen.update(<PlayedProbe accountKey={null} />);
    });
    expect(allText(screen)).toBe('loading');
    expect(mockUnsubscribes[0]).toHaveBeenCalled();
    expect(mockSubscribePlayed).toHaveBeenCalledTimes(1);
    await act(async () => {
      screen.update(<PlayedProbe accountKey="existing-uid" />);
    });
    expect(allText(screen)).toBe('lesson-2');
  });

  it('re-subscribes when the account changes straight from one uid to another', async () => {
    const screen = await render(<PlayedProbe accountKey="uid-a" />);
    expect(allText(screen)).toBe('lesson-1');
    await act(async () => {
      screen.update(<PlayedProbe accountKey="uid-b" />);
    });
    expect(mockUnsubscribes[0]).toHaveBeenCalled();
    expect(mockSubscribePlayed).toHaveBeenCalledTimes(2);
    expect(allText(screen)).toBe('lesson-2');
  });

  it('never shows the previous account’s set on the first render with a new key', async () => {
    const screen = await render(<PlayedProbe accountKey="uid-a" />);
    expect(allText(screen)).toBe('lesson-1');
    await act(async () => {
      screen.update(<PlayedProbe accountKey="uid-b" />);
    });
    const underB = renders.filter((entry) => entry.startsWith('uid-b='));
    expect(underB[0]).toBe('uid-b=loading');
    expect(underB).not.toContain('uid-b=lesson-1');
    await act(async () => {
      screen.update(<PlayedProbe accountKey={null} />);
    });
    const betweenAccounts = renders.filter((entry) => entry.startsWith('null='));
    expect(betweenAccounts.length).toBeGreaterThan(0);
    expect(betweenAccounts.every((entry) => entry === 'null=loading')).toBe(true);
  });

  it('subscribes once when no key is passed (Shanks)', async () => {
    const screen = await render(<PlayedProbe />);
    expect(allText(screen)).toBe('lesson-1');
    await act(async () => {
      screen.update(<PlayedProbe />);
    });
    expect(mockSubscribePlayed).toHaveBeenCalledTimes(1);
  });
});

describe('useRecentReflections accountKey (BOI-33)', () => {
  it('rebuilds the subscription when the account changes and holds at loading between accounts', async () => {
    const screen = await render(<RecentProbe accountKey="anon-uid" />);
    expect(allText(screen)).toBe('reflection-1');
    await act(async () => {
      screen.update(<RecentProbe accountKey={null} />);
    });
    expect(allText(screen)).toBe('loading');
    await act(async () => {
      screen.update(<RecentProbe accountKey="existing-uid" />);
    });
    expect(allText(screen)).toBe('reflection-2');
    expect(mockUnsubscribes[0]).toHaveBeenCalled();
  });

  it('never shows the previous account’s reflections on the first render after a key change', async () => {
    const screen = await render(<RecentProbe accountKey="uid-a" />);
    expect(allText(screen)).toBe('reflection-1');
    await act(async () => {
      screen.update(<RecentProbe accountKey={null} />);
    });
    const betweenAccounts = renders.filter((entry) => entry.startsWith('null='));
    expect(betweenAccounts.length).toBeGreaterThan(0);
    expect(betweenAccounts.every((entry) => entry === 'null=loading')).toBe(true);
    await act(async () => {
      screen.update(<RecentProbe accountKey="uid-b" />);
    });
    const underB = renders.filter((entry) => entry.startsWith('uid-b='));
    expect(underB[0]).toBe('uid-b=loading');
    expect(underB).toContain('uid-b=reflection-2');
    expect(underB).not.toContain('uid-b=reflection-1');
  });
});
