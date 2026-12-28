// Home's top nav (BOI-33): the gear opens Settings. The account button went with sign-in (BOI-42).
import React from 'react';

import TodayRoute from '../../app/(tabs)/index';
import { Home } from '../screens/Home';
import { HomeTopNav } from '../screens/home/HomeTopNav';
import { getByLabel, press, queryAllByLabel, render } from '../testing/render.testutil';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: (href: string) => mockPush(href) }) }));
// The real Home and HomeTopNav render, so a Home that stopped wiring a handler fails here.
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../playback/store', () => ({ usePlaybackStore: () => undefined }));
jest.mock('../playback/selectors', () => ({
  selectHasActiveSession: jest.fn(),
  selectNowPlaying: jest.fn(),
  selectSessionMeta: jest.fn(),
}));
jest.mock('../firebase', () => ({
  pickTodayCardData: jest.fn(),
  useCourses: () => ({ status: 'loading' }),
  useMeditations: () => ({ status: 'loading' }),
}));
jest.mock('../practiceLog/PlayedLessonsProvider', () => ({ usePlayedLessonIds: () => new Set<string>() }));
jest.mock('../theme/coverFromTheme', () => ({ coverKindForTheme: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Today route top nav (BOI-33)', () => {
  it('opens Settings from the gear', async () => {
    const screen = await render(<TodayRoute />);
    await press(getByLabel(screen, 'Settings'));
    expect(mockPush).toHaveBeenCalledWith('/settings');
  });
});

describe('Home', () => {
  it('passes its settings handler to the top nav, and shows no account button', async () => {
    const onOpenSettings = jest.fn();
    const screen = await render(<Home onOpenSettings={onOpenSettings} />);
    expect(queryAllByLabel(screen, 'Account')).toHaveLength(0);
    await press(getByLabel(screen, 'Settings'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});

describe('HomeTopNav', () => {
  it('calls the settings handler from its button', async () => {
    const onOpenSettings = jest.fn();
    const screen = await render(<HomeTopNav onOpenSettings={onOpenSettings} />);
    await press(getByLabel(screen, 'Settings'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});
