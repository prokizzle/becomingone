// Home's top-nav buttons navigate (BOI-33): the account button opens the account surface, and the
// gear opens Settings. Both used to be no-ops.
import React from 'react';

import TodayRoute from '../../app/(tabs)/index';
import { Home } from '../screens/Home';
import { HomeTopNav } from '../screens/home/HomeTopNav';
import { getByLabel, press, render } from '../testing/render.testutil';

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
  usePlayedLessonIdsCtx: () => ({ status: 'loading' }),
}));
jest.mock('../theme/coverFromTheme', () => ({ coverKindForTheme: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Today route top nav (BOI-33)', () => {
  it('opens the account surface from the account button', async () => {
    const screen = await render(<TodayRoute />);
    await press(getByLabel(screen, 'Account'));
    expect(mockPush).toHaveBeenCalledWith('/account');
  });

  it('opens Settings from the gear', async () => {
    const screen = await render(<TodayRoute />);
    await press(getByLabel(screen, 'Settings'));
    expect(mockPush).toHaveBeenCalledWith('/settings');
  });
});

describe('Home', () => {
  it('passes its account and settings handlers to the top nav buttons', async () => {
    const onOpenProfile = jest.fn();
    const onOpenSettings = jest.fn();
    const screen = await render(<Home onOpenProfile={onOpenProfile} onOpenSettings={onOpenSettings} />);
    await press(getByLabel(screen, 'Account'));
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
    await press(getByLabel(screen, 'Settings'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});

describe('HomeTopNav', () => {
  it('calls the account and settings handlers from their buttons', async () => {
    const onOpenProfile = jest.fn();
    const onOpenSettings = jest.fn();
    const screen = await render(<HomeTopNav onOpenProfile={onOpenProfile} onOpenSettings={onOpenSettings} />);
    await press(getByLabel(screen, 'Account'));
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
    await press(getByLabel(screen, 'Settings'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});
