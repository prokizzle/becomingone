// Settings: Start fresh on this phone (playback, practice log, catalog cache), and the licenses.
import React from 'react';
import { Alert } from 'react-native';
import { act } from 'react-test-renderer';

import SettingsRoute from '../../app/settings';
import { Switch } from 'react-native';
import { flip, getByLabel, getByText, press, queryAllByLabel, queryAllByText, render, settle } from '../testing/render.testutil';

const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockLaunchLicenses = jest.fn();
const mockClearAll = jest.fn(async () => undefined);
const mockClearPlayback = jest.fn(async () => undefined);
const mockClearCatalogCache = jest.fn(async () => undefined);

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
jest.mock('../practiceLog/appLog', () => ({ appPracticeLog: { clearAll: () => mockClearAll() } }));
const mockBellStore = new Map<string, boolean>();
const mockLength = { value: null as number | null };
const mockSaveLength = jest.fn(async (_id: string, minutes: number | null) => {
  mockLength.value = minutes;
});
const mockSaveBell = jest.fn(async (id: string, on: boolean) => {
  mockBellStore.set(id, on);
});
jest.mock('../wiring', () => ({
  clearCatalogCache: () => mockClearCatalogCache(),
  clearPlayback: () => mockClearPlayback(),
  LISTENER_ID: 'device',
  sessionLengthPreference: {
    load: async () => mockLength.value,
    save: (id: string, minutes: number | null) => mockSaveLength(id, minutes),
  },
  closingBellPreference: {
    load: async (id: string) => mockBellStore.get(id) ?? true,
    save: (id: string, on: boolean) => mockSaveBell(id, on),
  },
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
  mockBellStore.clear();
  mockLength.value = null;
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
    expect(mockClearPlayback).toHaveBeenCalledTimes(1);
    expect(mockClearCatalogCache).toHaveBeenCalledTimes(1);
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
    expect(mockClearPlayback).toHaveBeenCalledTimes(1);
    expect(mockClearCatalogCache).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('opens the licenses and goes back', async () => {
    const screen = await render(<SettingsRoute />);
    await press(getByText(screen, 'Open-source licenses'));
    expect(mockLaunchLicenses).toHaveBeenCalledWith('Open-source licenses');
    await press(getByLabel(screen, 'Back'));
    expect(mockBack).toHaveBeenCalled();
  });

  it('shows the stored closing bell switch and saves a flip for this phone', async () => {
    mockBellStore.set('device', false);
    const screen = await render(<SettingsRoute />);
    await settle();
    const toggle = () => screen.root.findByType(Switch);
    expect(toggle().props.value).toBe(false);
    expect(toggle().props.disabled).toBe(false);
    await flip(toggle(), true);
    expect(mockSaveBell).toHaveBeenCalledWith('device', true);
    expect(toggle().props.value).toBe(true);
  });

  it('a closing bell save that fails flips back, logs it and says so', async () => {
    mockSaveBell.mockRejectedValueOnce(new Error('disk'));
    const screen = await render(<SettingsRoute />);
    await settle();
    await flip(screen.root.findByType(Switch), false);
    await settle();
    expect(screen.root.findByType(Switch).props.value).toBe(true);
    expect(console.warn).toHaveBeenCalledWith('[settings] save_failed', expect.any(Error));
    expect(jest.mocked(Alert.alert)).toHaveBeenLastCalledWith('Couldn’t save this setting', expect.any(String));
  });

  it('steps the default session length through the config’s lengths and saves each step', async () => {
    const screen = await render(<SettingsRoute />);
    await settle();
    expect(queryAllByLabel(screen, 'Shorter default length, now As recorded')).toHaveLength(0);
    await press(getByLabel(screen, 'Longer default length, now As recorded'));
    expect(mockSaveLength).toHaveBeenLastCalledWith('device', 5);
    await press(getByLabel(screen, 'Longer default length, now 5 minutes'));
    expect(mockSaveLength).toHaveBeenLastCalledWith('device', 10);
    await press(getByLabel(screen, 'Shorter default length, now 10 minutes'));
    expect(mockSaveLength).toHaveBeenLastCalledWith('device', 5);
  });

  it('the longest default length offers no longer step', async () => {
    mockLength.value = 60;
    const screen = await render(<SettingsRoute />);
    await settle();
    expect(queryAllByLabel(screen, 'Longer default length, now 60 minutes')).toHaveLength(0);
    expect(queryAllByLabel(screen, 'Shorter default length, now 60 minutes')).toHaveLength(1);
  });
});
