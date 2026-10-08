import React from 'react';
import { act } from 'react-test-renderer';
import { Text } from 'react-native';

import { createOnboardingGate, ONBOARDING_COMPLETE_KEY, type OnboardingGate as Gate } from '../state/onboardingGate';
import { allText, render } from '../testing/render.testutil';
import { OnboardingGate } from './OnboardingGate';

jest.mock('expo-router', () => {
  const { Text: MockText } = jest.requireActual('react-native');
  return { Redirect: ({ href }: { href: string }) => <MockText>{`redirect:${href}`}</MockText> };
});
jest.mock('./onboardingGateInstance', () => ({ onboardingGate: { cachedRoute: () => 'tabs' } }));

function gateWith(stored: Record<string, string>, permanent = false): Gate {
  return createOnboardingGate({
    storage: {
      getItem: async (key) => stored[key] ?? null,
      setItem: async () => undefined,
    },
    hasPermanentAccount: async () => permanent,
    report: jest.fn(),
  });
}

const Today = () => <Text>TODAY</Text>;

describe('OnboardingGate (BOI-33)', () => {
  it('redirects a fresh install to onboarding and never shows Today', async () => {
    const screen = await render(
      <OnboardingGate gate={gateWith({})}>
        <Today />
      </OnboardingGate>,
    );
    expect(allText(screen)).toContain('redirect:/onboarding');
    expect(allText(screen)).not.toContain('TODAY');
  });

  it('shows the tabs once onboarding is complete', async () => {
    const screen = await render(
      <OnboardingGate gate={gateWith({ [ONBOARDING_COMPLETE_KEY]: '1' })}>
        <Today />
      </OnboardingGate>,
    );
    expect(allText(screen)).toBe('TODAY');
  });

  it('shows the tabs to a returning signed-in user with no flag', async () => {
    const screen = await render(
      <OnboardingGate gate={gateWith({}, true)}>
        <Today />
      </OnboardingGate>,
    );
    expect(allText(screen)).toBe('TODAY');
  });

  it('renders neither Today nor a redirect while the gate is still deciding', async () => {
    const pending: Gate = {
      cachedRoute: () => null,
      resolveLaunchRoute: () => new Promise(() => undefined),
      markComplete: async () => undefined,
    };
    const screen = await render(
      <OnboardingGate gate={pending}>
        <Today />
      </OnboardingGate>,
    );
    expect(allText(screen)).toBe('');
    expect(screen.root.findAllByProps({ testID: 'onboarding-gate-pending' }).length).toBeGreaterThan(0);
  });

  it('ignores a decision that lands after unmount', async () => {
    let decide: (route: 'tabs') => void = () => undefined;
    const slow: Gate = {
      cachedRoute: () => null,
      resolveLaunchRoute: () => new Promise((resolve) => (decide = resolve)),
      markComplete: async () => undefined,
    };
    const screen = await render(
      <OnboardingGate gate={slow}>
        <Today />
      </OnboardingGate>,
    );
    await act(async () => {
      screen.unmount();
    });
    await act(async () => {
      decide('tabs');
    });
    expect(screen.toJSON()).toBeNull();
  });

  it('uses the app gate by default, rendering at once from its cached route', async () => {
    const screen = await render(
      <OnboardingGate>
        <Today />
      </OnboardingGate>,
    );
    expect(allText(screen)).toBe('TODAY');
  });
});
