// The tabs layout is where launch lands (`/` matches (tabs)/index): it shows the tabs at once,
// with no onboarding gate in front.
import type React from 'react';

import TabLayout from '../../app/(tabs)/_layout';
import { allText, render } from '../testing/render.testutil';

const mockScreens: string[] = [];

jest.mock('expo-router', () => {
  const { Text: MockText } = jest.requireActual('react-native');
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
  return { Tabs };
});
jest.mock('../playback/MiniPlayerHost', () => ({ MiniPlayerHost: () => null }));

describe('(tabs) layout', () => {
  it('shows the Today, Library and History tabs on launch', async () => {
    mockScreens.length = 0;
    const screen = await render(<TabLayout />);
    expect(allText(screen)).toBe('TABS');
    expect(mockScreens).toEqual(['index', 'library', 'history']);
  });
});
