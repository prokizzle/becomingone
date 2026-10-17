// Each onboarding step navigates once per press (BOI-30). The stack fades for 220 ms and
// router.push always adds a screen, so a second tap before the next step covers this one used to
// stack that step twice; a double tap on Back popped two screens.
import React from 'react';

import OnboardingIndex from '../../app/onboarding/index';
import IntentionsRoute from '../../app/onboarding/intentions';
import PremiseRoute from '../../app/onboarding/premise';
import PrimerRoute from '../../app/onboarding/primer';
import ReadyRoute from '../../app/onboarding/ready';
import RhythmRoute from '../../app/onboarding/rhythm';
import { render, settle } from '../testing/render.testutil';

type Handler = (...args: unknown[]) => unknown;

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockProps: Record<string, Record<string, Handler>> = {};
// The latest focus callback each screen registered; calling it again is the screen regaining focus.
const mockFocus: Array<() => void> = [];

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: {
      push: (href: string) => mockPush(href),
      replace: (href: string) => mockReplace(href),
      back: () => mockBack(),
    },
    useFocusEffect: (effect: () => void) => {
      useEffect(() => {
        mockFocus.push(effect);
        effect();
      }, [effect]);
    },
  };
});
jest.mock('../navigation/onboardingGateInstance', () => ({ markOnboardingComplete: async () => {} }));

function mockScreen(name: string) {
  return (props: Record<string, Handler>) => {
    mockProps[name] = props;
    return null;
  };
}
jest.mock('../screens/onboarding/Welcome', () => ({ Welcome: mockScreen('Welcome') }));
jest.mock('../screens/onboarding/Premise', () => ({ Premise: mockScreen('Premise') }));
jest.mock('../screens/onboarding/Primer', () => ({ Primer: mockScreen('Primer') }));
jest.mock('../screens/onboarding/Intentions', () => ({ Intentions: mockScreen('Intentions') }));
jest.mock('../screens/onboarding/Rhythm', () => ({ Rhythm: mockScreen('Rhythm') }));
jest.mock('../screens/onboarding/Ready', () => ({ Ready: mockScreen('Ready') }));

const rhythm = { timeOfDay: 'Morning', reminderTime: '07:30', minutes: 10 };

beforeEach(() => {
  jest.clearAllMocks();
  mockFocus.length = 0;
});

describe('onboarding navigates once per press (BOI-30)', () => {
  it.each([
    ['Welcome Begin', OnboardingIndex, 'Welcome', 'onBegin', [], '/onboarding/premise'],
    ['Premise Continue', PremiseRoute, 'Premise', 'onContinue', [], '/onboarding/primer'],
    ['Premise Skip', PremiseRoute, 'Premise', 'onSkip', [], '/onboarding/intentions'],
    ['Primer Continue', PrimerRoute, 'Primer', 'onContinue', [], '/onboarding/intentions'],
    ['Primer Skip', PrimerRoute, 'Primer', 'onSkip', [], '/onboarding/intentions'],
    ['Intentions Continue', IntentionsRoute, 'Intentions', 'onContinue', [['calm']], '/onboarding/rhythm'],
    ['Intentions Skip', IntentionsRoute, 'Intentions', 'onSkip', [['calm']], '/onboarding/rhythm'],
    ['Rhythm Continue', RhythmRoute, 'Rhythm', 'onContinue', [rhythm], '/onboarding/ready'],
    ['Rhythm Skip', RhythmRoute, 'Rhythm', 'onSkip', [rhythm], '/onboarding/ready'],
  ] as const)('%s pushes one screen on a double tap', async (_label, Route, screen, handler, args, href) => {
    await render(<Route />);
    const press = mockProps[screen][handler];
    press(...args);
    press(...args);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(href);
  });

  it('Continue and Skip together still push once', async () => {
    await render(<PremiseRoute />);
    mockProps.Premise.onContinue();
    mockProps.Premise.onSkip();
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it('navigates again after the person comes back to the step', async () => {
    await render(<PremiseRoute />);
    mockProps.Premise.onContinue();
    mockFocus[mockFocus.length - 1](); // Back from Primer: Premise is focused again.
    mockProps.Premise.onContinue();
    expect(mockPush).toHaveBeenCalledTimes(2);
  });

  it('Ready Begin enters the app once on a double tap', async () => {
    await render(<ReadyRoute />);
    mockProps.Ready.onBegin();
    mockProps.Ready.onBegin();
    await settle();
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
  });

  it('Ready Back goes back one screen on a double tap', async () => {
    await render(<ReadyRoute />);
    mockProps.Ready.onBack();
    mockProps.Ready.onBack();
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
