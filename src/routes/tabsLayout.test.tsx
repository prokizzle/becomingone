// The tabs layout is where launch lands (`/` matches (tabs)/index): it shows the tabs at once,
// with no onboarding gate in front.
import { MeditationPlayer } from '@prokizzle/expo-meditation-player';
import type React from 'react';
import { act } from 'react-test-renderer';

import TabLayout from '../../app/(tabs)/_layout';
import { playerDock } from '../player/dock';
import { TAB_BAR_HEIGHT } from '../navigation/tabBar';
import { allText, render } from '../testing/render.testutil';

const mockScreens: string[] = [];

jest.mock('expo-router', () => {
  const { Text: MockText } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  function Tabs({ children }: { children: React.ReactNode }) {
    return (
      <>
        <MockText>TABS</MockText>
        {children}
      </>
    );
  }
  Tabs.Screen = function TabsScreen({ name }: { name: string }) {
    mockScreens.push(name);
    return null;
  };
  // Focus is immediate here: the effect runs on mount and its cleanup on unmount.
  function useFocusEffect(effect: () => undefined | (() => void)) {
    useEffect(effect, [effect]);
  }
  return { Tabs, useFocusEffect };
});

describe('(tabs) layout', () => {
  it('shows the Today, Library and History tabs on launch', async () => {
    mockScreens.length = 0;
    const screen = await render(<TabLayout />);
    expect(allText(screen)).toBe('TABS');
    expect(mockScreens).toEqual(['index', 'library', 'history']);
  });

  it('lifts the native mini bar above the tabs while they have focus', async () => {
    jest.mocked(MeditationPlayer.setBottomOffset).mockClear();
    const screen = await render(<TabLayout />);
    expect(MeditationPlayer.setBottomOffset).toHaveBeenLastCalledWith(TAB_BAR_HEIGHT);
    await act(async () => {
      screen.unmount();
    });
    expect(MeditationPlayer.setBottomOffset).toHaveBeenLastCalledWith(0);
  });

  // A lesson opened from a course (a root Stack screen, so the tabs have blurred) mounts the bar.
  // The mount must not carry its own offset: the kit applies one passed at mount, which would
  // lift the bar over a tab bar that is not on screen.
  it('a mount after the tabs blur leaves the bar at the bottom', async () => {
    const screen = await render(<TabLayout />);
    await act(async () => {
      screen.unmount();
    });
    jest.mocked(MeditationPlayer.setBottomOffset).mockClear();
    jest.mocked(MeditationPlayer.mount).mockClear();
    await playerDock.mount();
    expect(MeditationPlayer.mount).toHaveBeenCalledTimes(1);
    expect(jest.mocked(MeditationPlayer.mount).mock.calls[0][0]).not.toHaveProperty('bottomOffset');
    expect(MeditationPlayer.setBottomOffset).not.toHaveBeenCalled();
    playerDock.dismiss();
  });
});
