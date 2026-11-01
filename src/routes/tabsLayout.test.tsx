// The tabs layout is where launch lands (`/` matches (tabs)/index), so it holds the onboarding
// gate (BOI-33): a fresh install is redirected to onboarding and never sees Today.
import type React from 'react';

import TabLayout from '../../app/(tabs)/_layout';
import { allText, render } from '../testing/render.testutil';

let mockRoute: 'onboarding' | 'tabs' = 'onboarding';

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
  Tabs.Screen = function TabsScreen() {
    return null;
  };
  function Redirect({ href }: { href: string }) {
    return <MockText>{`redirect:${href}`}</MockText>;
  }
  return { Tabs, Redirect };
});
jest.mock('../playback/MiniPlayerHost', () => ({ MiniPlayerHost: () => null }));
jest.mock('../navigation/onboardingGateInstance', () => ({
  onboardingGate: {
    cachedRoute: () => null,
    resolveLaunchRoute: async () => mockRoute,
    markComplete: async () => undefined,
  },
}));

describe('(tabs) layout (BOI-33)', () => {
  it('redirects a fresh install to onboarding instead of showing the tabs', async () => {
    mockRoute = 'onboarding';
    const screen = await render(<TabLayout />);
    expect(allText(screen)).toBe('redirect:/onboarding');
  });

  it('shows the tabs to someone who has finished onboarding', async () => {
    mockRoute = 'tabs';
    const screen = await render(<TabLayout />);
    expect(allText(screen)).toBe('TABS');
  });
});
