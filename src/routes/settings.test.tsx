// Settings has an Account row that opens the account surface (BOI-33).
import React from 'react';

import SettingsRoute from '../../app/settings';
import { getByLabel, getByText, press, render } from '../testing/render.testutil';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockLaunchLicenses = jest.fn();

jest.mock('expo-router', () => {
  function Screen() {
    return null;
  }
  return {
    router: { push: (href: string) => mockPush(href), back: () => mockBack() },
    Stack: { Screen },
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-legal', () => ({
  ReactNativeLegal: { launchLicenseListScreen: (title: string) => mockLaunchLicenses(title) },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Settings route (BOI-33)', () => {
  it('opens the account surface from the Account row', async () => {
    const screen = await render(<SettingsRoute />);
    await press(getByText(screen, 'Account'));
    expect(mockPush).toHaveBeenCalledWith('/account');
  });

  it('still opens the licenses and goes back', async () => {
    const screen = await render(<SettingsRoute />);
    await press(getByText(screen, 'Open-source licenses'));
    expect(mockLaunchLicenses).toHaveBeenCalledWith('Open-source licenses');
    await press(getByLabel(screen, 'Back'));
    expect(mockBack).toHaveBeenCalled();
  });
});
