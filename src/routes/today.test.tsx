// Home's top nav: the gear opens Settings.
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
jest.mock('../data/catalogHooks', () => ({
  useCourses: () => ({ status: 'loading' }),
  useMeditations: () => ({ status: 'loading' }),
}));
jest.mock('../data/progress', () => ({ pickTodayCardData: jest.fn() }));
jest.mock('../practiceLog/PlayedLessonsProvider', () => ({ usePlayedLessonIds: () => new Set<string>() }));
jest.mock('../theme/themes', () => ({ coverKeyForTheme: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Today route top nav', () => {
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
