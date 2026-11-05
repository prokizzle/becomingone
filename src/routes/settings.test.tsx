// Settings (BOI-42): Delete my data with the Supabase backend, and the licenses.
import React from 'react';
import { Alert } from 'react-native';
import { act } from 'react-test-renderer';

import SettingsRoute from '../../app/settings';
import { allText, getByLabel, getByText, press, queryAllByText, render } from '../testing/render.testutil';

const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockLaunchLicenses = jest.fn();
const mockDeleteMyData = jest.fn();
const mockClearAll = jest.fn(async () => undefined);
const mockRemoveItem = jest.fn(async (_key: string) => undefined);
let mockUseSupabase = true;
let mockUser: { uid: string } | null = { uid: 'anon-1' };

jest.mock('expo-router', () => {
  function Screen() {
    return null;
  }
  return {
    router: { replace: (href: string) => mockReplace(href), back: () => mockBack() },
    Stack: { Screen },
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-legal', () => ({
  ReactNativeLegal: { launchLicenseListScreen: (title: string) => mockLaunchLicenses(title) },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { removeItem: (key: string) => mockRemoveItem(key) },
}));
jest.mock('../supabase/config', () => ({
  get USE_SUPABASE() {
    return mockUseSupabase;
  },
  get USE_FIREBASE_CATALOG() {
    return !mockUseSupabase;
  },
  get CATALOG_SOURCE() {
    return mockUseSupabase ? 'supabase' : 'firebase';
  },
}));
jest.mock('../supabase/deletionClient', () => ({ deleteMyData: (...args: unknown[]) => mockDeleteMyData(...args) }));
const mockForgetPlayback = jest.fn(async () => undefined);
jest.mock('../playback/forgetPlayback', () => ({ forgetPlayback: () => mockForgetPlayback() }));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('../firebase/auth', () => ({ useAuthUser: () => mockUser }));
jest.mock('../practiceLog/becomingOneLog', () => ({
  BECOMINGONE_LOG_PREFIX: 'becomingone-log-v1:',
  becomingOnePracticeLog: { clearAll: () => mockClearAll() },
}));

type AlertButton = { text?: string; onPress?: () => void };

async function confirm(text: string) {
  const buttons = jest.mocked(Alert.alert).mock.lastCall?.[2] as AlertButton[];
  await act(async () => {
    buttons.find((button) => button.text === text)?.onPress?.();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUseSupabase = true;
  mockUser = { uid: 'anon-1' };
  mockDeleteMyData.mockImplementation(async (_uid: string, clear: () => Promise<void>) => {
    await clear();
    return { deviceCleared: true, session: 'anonymous' };
  });
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

describe('Settings route (BOI-42)', () => {
  it('Delete my data confirms, deletes the account, clears the phone and starts onboarding again', async () => {
    const screen = await render(<SettingsRoute />);
    await press(getByText(screen, 'Delete my data'));
    expect(jest.mocked(Alert.alert).mock.lastCall?.[0]).toBe('Delete your data?');
    await confirm('Delete');
    expect(mockDeleteMyData).toHaveBeenCalledWith('anon-1', expect.any(Function));
    expect(mockClearAll).toHaveBeenCalledTimes(1);
    expect(mockRemoveItem).toHaveBeenCalledWith('becomingone.onboarding-complete.v1');
    expect(jest.mocked(Alert.alert)).toHaveBeenLastCalledWith('Your data is deleted', undefined);
    expect(mockReplace).toHaveBeenCalledWith('/onboarding');
  });

  it('Cancel deletes nothing; a failure stays in Settings', async () => {
    const screen = await render(<SettingsRoute />);
    await press(getByText(screen, 'Delete my data'));
    await confirm('Cancel');
    expect(mockDeleteMyData).not.toHaveBeenCalled();
    mockDeleteMyData.mockRejectedValueOnce(new Error('offline'));
    await press(getByText(screen, 'Delete my data'));
    await confirm('Delete');
    expect(jest.mocked(Alert.alert)).toHaveBeenLastCalledWith('Couldn’t delete', expect.any(String));
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('offers no delete without a session, or on the Firebase backend (until BOI-20)', async () => {
    mockUser = null;
    const noSession = await render(<SettingsRoute />);
    // Shown, but not pressable until a session exists.
    expect(allText(noSession)).toContain('Delete my data');
    expect(queryAllByText(noSession, 'Delete my data')).toHaveLength(0);
    mockUseSupabase = false;
    const firebase = await render(<SettingsRoute />);
    expect(queryAllByText(firebase, 'Delete my data')).toHaveLength(0);
  });

  it('Start fresh on this phone confirms, clears the phone, keeps the account and starts onboarding again', async () => {
    const screen = await render(<SettingsRoute />);
    await press(getByText(screen, 'Start fresh on this phone'));
    expect(jest.mocked(Alert.alert).mock.lastCall?.[0]).toBe('Start fresh?');
    await confirm('Start fresh');
    expect(mockClearAll).toHaveBeenCalledTimes(1);
    expect(mockRemoveItem).toHaveBeenCalledWith('becomingone.onboarding-complete.v1');
    expect(mockForgetPlayback).toHaveBeenCalledTimes(1);
    expect(mockDeleteMyData).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/onboarding');
    // No done dialog: landing on onboarding is the confirmation.
    expect(jest.mocked(Alert.alert)).toHaveBeenCalledTimes(1);
  });

  it('Start fresh is offered on the Firebase backend and without a session too', async () => {
    mockUseSupabase = false;
    mockUser = null;
    const screen = await render(<SettingsRoute />);
    expect(queryAllByText(screen, 'Start fresh on this phone')).toHaveLength(1);
    await press(getByText(screen, 'Start fresh on this phone'));
    await confirm('Start fresh');
    expect(mockClearAll).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/onboarding');
  });

  it('a failed Start fresh says so and stays in Settings', async () => {
    mockClearAll.mockRejectedValueOnce(new Error('storage'));
    const screen = await render(<SettingsRoute />);
    await press(getByText(screen, 'Start fresh on this phone'));
    await confirm('Start fresh');
    expect(jest.mocked(Alert.alert)).toHaveBeenLastCalledWith('Couldn’t start fresh', expect.any(String));
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('opens the licenses and goes back', async () => {
    const screen = await render(<SettingsRoute />);
    await press(getByText(screen, 'Open-source licenses'));
    expect(mockLaunchLicenses).toHaveBeenCalledWith('Open-source licenses');
    await press(getByLabel(screen, 'Back'));
    expect(mockBack).toHaveBeenCalled();
  });
});
