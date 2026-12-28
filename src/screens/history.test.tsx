// History: stats, streak and calendar computed from the on-device practice log, and the screen
// that shows them.
import React from 'react';

import { History } from './History';
import { WEEKDAY_LABELS, buildCalendar, computeStats, dayKey, recentEntries, streakDays } from './historyData';
import { allText, getByLabel, press, render } from '../testing/render.testutil';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// Local times, so the day boundaries hold in any time zone.
const NOW = new Date(2026, 11, 27, 18, 0); // Sunday 27 Dec 2026, 18:00
const daysAgo = (n: number, hour = 9) => new Date(2026, 11, 27 - n, hour, 0);
const logged = (at: Date, durationSeconds = 600, lessonId = 'lesson-a') => ({
  lessonId,
  durationSeconds,
  createdAt: at.toISOString(),
});

describe('streakDays', () => {
  it('streakDays counts consecutive days ending today; a gap resets it', () => {
    const unbroken = [logged(daysAgo(0)), logged(daysAgo(1)), logged(daysAgo(1, 20)), logged(daysAgo(2))];
    expect(streakDays(unbroken, NOW)).toBe(3);

    const gap = [logged(daysAgo(0)), logged(daysAgo(1)), logged(daysAgo(3)), logged(daysAgo(4))];
    expect(streakDays(gap, NOW)).toBe(2);
  });

  it('is zero with no session today', () => {
    expect(streakDays([logged(daysAgo(1)), logged(daysAgo(2))], NOW)).toBe(0);
    expect(streakDays([], NOW)).toBe(0);
  });
});

describe('computeStats', () => {
  it('stats sum sessions and minutes from the log', () => {
    const sessions = [logged(daysAgo(0), 600), logged(daysAgo(1), 300), logged(daysAgo(9), 90)];
    expect(computeStats(sessions, NOW)).toEqual({ sessions: 3, minutes: 17, streakDays: 2 });
  });

  it('is all zeros for an empty log', () => {
    expect(computeStats([], NOW)).toEqual({ sessions: 0, minutes: 0, streakDays: 0 });
  });
});

describe('buildCalendar', () => {
  it('returns five Monday-first weeks ending with the week of today', () => {
    const days = buildCalendar([logged(daysAgo(0)), logged(daysAgo(2))], NOW);
    expect(days).toHaveLength(35);
    expect(new Date(`${days[0].date}T12:00`).getDay()).toBe(1);
    expect(days.filter((d) => d.today)).toEqual([{ date: dayKey(NOW), done: true, today: true, future: false }]);
    expect(days.find((d) => d.date === dayKey(daysAgo(2)))?.done).toBe(true);
    expect(days.find((d) => d.date === dayKey(daysAgo(1)))?.done).toBe(false);
    expect(days.at(-1)).toMatchObject({ today: true }); // 27 Dec 2026 is a Sunday
  });

  it('marks days after today as future', () => {
    const wednesday = new Date(2026, 11, 23, 12);
    const days = buildCalendar([], wednesday);
    expect(days.slice(-4).every((d) => d.future)).toBe(true);
    expect(days.filter((d) => d.future)).toHaveLength(4);
  });
});

describe('recentEntries', () => {
  it('names each session by its lesson title, newest first as given, up to the limit', () => {
    const sessions = [logged(daysAgo(0), 600, 'a'), logged(daysAgo(1), 125, 'b'), logged(daysAgo(2), 60, 'c')];
    const titles = new Map([['a', 'Morning breath']]);
    expect(recentEntries(sessions, (id) => titles.get(id), 2)).toEqual([
      { lessonId: 'a', title: 'Morning breath', minutes: 10, at: daysAgo(0) },
      { lessonId: 'b', title: 'Meditation', minutes: 2, at: daysAgo(1) },
    ]);
  });
});

describe('WEEKDAY_LABELS', () => {
  it('has 7 Monday-first labels', () => {
    expect(WEEKDAY_LABELS).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
  });
});

describe('History screen', () => {
  it('shows the stats, the recent sessions and opens Settings', async () => {
    const onOpenSettings = jest.fn();
    const screen = await render(
      <History
        stats={{ sessions: 4, minutes: 32, streakDays: 3 }}
        calendar={buildCalendar([], NOW)}
        recent={[{ lessonId: 'a', title: 'Morning breath', minutes: 10, at: daysAgo(0) }]}
        onOpenSettings={onOpenSettings}
      />,
    );
    const text = allText(screen);
    expect(text).toContain('day streak');
    expect(text).toContain('32');
    expect(text).toContain('4 sessions');
    expect(text).toContain('Morning breath');
    expect(text).toContain('10 min');
    await press(getByLabel(screen, 'Settings'));
    expect(onOpenSettings).toHaveBeenCalled();
  });

  it('says so when there are no sessions yet', async () => {
    const screen = await render(
      <History stats={{ sessions: 0, minutes: 0, streakDays: 0 }} calendar={buildCalendar([], NOW)} recent={[]} />,
    );
    expect(allText(screen)).toContain('No sessions yet');
  });
});
