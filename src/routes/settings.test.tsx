// Settings: Start fresh on this phone (playback, practice log, catalog cache), and the licenses.
import React from 'react';
import { Alert } from 'react-native';
import { act } from 'react-test-renderer';

import SettingsRoute from '../../app/settings';
import { getByLabel, getByText, press, queryAllByText, render } from '../testing/render.testutil';

const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockLaunchLicenses = jest.fn();
const mockClearAll = jest.fn(async () => undefined);
const mockForgetPlayback = jest.fn(async () => undefined);
const mockRemoveItem = jest.fn(async (_key: string) => undefined);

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
jest.mock('../playback/forgetPlayback', () => ({ forgetPlayback: () => mockForgetPlayback() }));
jest.mock('../practiceLog/appLog', () => ({ appPracticeLog: { clearAll: () => mockClearAll() } }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { removeItem: (key: string) => mockRemoveItem(key) },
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
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('Settings route', () => {
  it('offers no Delete my data', async () => {
    const screen = await render(<SettingsRoute />);
    expect(queryAllByText(screen, 'Delete my data')).toHaveLength(0);
  });

  it('Start fresh on this phone confirms, clears the phone and returns to Today', async () => {
    const screen = await render(<SettingsRoute />);
    await press(getByText(screen, 'Start fresh on this phone'));
    expect(jest.mocked(Alert.alert).mock.lastCall?.[0]).toBe('Start fresh?');
    await confirm('Start fresh');
    expect(mockClearAll).toHaveBeenCalledTimes(1);
    expect(mockForgetPlayback).toHaveBeenCalledTimes(1);
    expect(mockRemoveItem).toHaveBeenCalledWith('static-catalog:v1');
    expect(mockReplace).toHaveBeenCalledWith('/');
    // No done dialog: landing on Today is the confirmation.
    expect(jest.mocked(Alert.alert)).toHaveBeenCalledTimes(1);
  });

  it('Cancel clears nothing', async () => {
    const screen = await render(<SettingsRoute />);
    await press(getByText(screen, 'Start fresh on this phone'));
    await confirm('Cancel');
    expect(mockClearAll).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('a failed Start fresh says so, logs it and stays in Settings', async () => {
    mockClearAll.mockRejectedValueOnce(new Error('storage'));
    const screen = await render(<SettingsRoute />);
    await press(getByText(screen, 'Start fresh on this phone'));
    await confirm('Start fresh');
    expect(jest.mocked(Alert.alert)).toHaveBeenLastCalledWith('Couldn’t start fresh', expect.any(String));
    expect(console.warn).toHaveBeenCalledWith('[reset] clear_device_data_failed', expect.any(Error));
    expect(mockForgetPlayback).toHaveBeenCalledTimes(1);
    expect(mockRemoveItem).toHaveBeenCalledTimes(1);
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
