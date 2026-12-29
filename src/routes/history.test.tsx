// The History tab: stats from the practice log, recent sessions named by the catalog, and Settings.
import React from 'react';
import { act } from 'react-test-renderer';

import HistoryRoute from '../../app/(tabs)/history';
import type { HistoryProps } from '../screens/History';
import { render } from '../testing/render.testutil';

const mockPush = jest.fn();
const mockHistory = jest.fn((_props: HistoryProps) => null);
let mockEmit: (sessions: unknown[]) => void = () => undefined;
const mockUnsubscribe = jest.fn();
const mockSubscribe = jest.fn((_limit: number, cb: (sessions: unknown[]) => void) => {
  mockEmit = cb;
  return mockUnsubscribe;
});

jest.mock('expo-router', () => ({ router: { push: (href: string) => mockPush(href) } }));
jest.mock('../screens/History', () => ({ History: (props: HistoryProps) => mockHistory(props) }));
jest.mock('../practiceLog/appLog', () => ({
  appPracticeLog: { subscribeRecentSessions: (limit: number, cb: (s: unknown[]) => void) => mockSubscribe(limit, cb) },
}));
jest.mock('../data/catalogHooks', () => ({
  useMeditations: () => ({ status: 'ready', data: [{ id: 'lesson-a', title: 'Morning breath' }] }),
  useSingleMeditations: () => ({ status: 'ready', data: [{ id: 'single-b', title: 'Evening wind-down' }] }),
}));

const lastProps = () => mockHistory.mock.lastCall![0];

describe('History route', () => {
  it('shows stats and recent sessions from the whole log, and opens Settings', async () => {
    const screen = await render(<HistoryRoute />);
    expect(mockSubscribe).toHaveBeenCalledWith(Number.POSITIVE_INFINITY, expect.any(Function));
    expect(lastProps().stats).toEqual({ sessions: 0, minutes: 0, streakDays: 0 });

    const now = new Date().toISOString();
    await act(async () =>
      mockEmit([
        { clientSessionId: 'c2', lessonId: 'single-b', durationSeconds: 300, completed: true, createdAt: now },
        { clientSessionId: 'c1', lessonId: 'lesson-a', durationSeconds: 600, completed: true, createdAt: now },
      ]),
    );
    expect(lastProps().stats).toEqual({ sessions: 2, minutes: 15, streakDays: 1 });
    expect(lastProps().recent.map((r) => r.title)).toEqual(['Evening wind-down', 'Morning breath']);
    expect(lastProps().calendar.filter((d) => d.done)).toHaveLength(1);

    lastProps().onOpenSettings?.();
    expect(mockPush).toHaveBeenCalledWith('/settings');

    await act(async () => screen.unmount());
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
  });

  it('moves today to the new day at local midnight while the tab stays mounted', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date(2026, 5, 10, 23, 59));
      const screen = await render(<HistoryRoute />);
      const todayCell = () => lastProps().calendar.find((d) => d.today)?.date;
      const before = todayCell();
      await act(async () => {
        jest.advanceTimersByTime(60_000);
      });
      expect(todayCell()).not.toBe(before);
      expect(lastProps().calendar.find((d) => d.date === before)?.today).toBe(false);
      await act(async () => screen.unmount());
    } finally {
      jest.useRealTimers();
    }
  });
});
