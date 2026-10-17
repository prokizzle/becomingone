// The onboarding ready route marks onboarding complete before it enters the app (BOI-33, BOI-42).
import React from 'react';

import ReadyRoute from '../../app/onboarding/ready';
import { render } from '../testing/render.testutil';

const order: string[] = [];
const mockReplace = jest.fn((href: string) => order.push(`replace:${href}`));
const mockBack = jest.fn();
const mockMarkComplete = jest.fn(async () => {
  order.push('markComplete');
});
let readyProps: Record<string, () => Promise<void> | void> = {};

jest.mock('expo-router', () => ({
  router: { replace: (href: string) => mockReplace(href), back: () => mockBack() },
  useFocusEffect: () => {},
}));
jest.mock('../navigation/onboardingGateInstance', () => ({
  markOnboardingComplete: () => mockMarkComplete(),
}));
jest.mock('../screens/onboarding/Ready', () => ({
  Ready: (props: Record<string, () => Promise<void> | void>) => {
    readyProps = props;
    return null;
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  order.length = 0;
});

describe('onboarding ready route (BOI-42)', () => {
  it('Begin records onboarding as complete, then enters the tabs', async () => {
    await render(<ReadyRoute />);
    await readyProps.onBegin();
    expect(order).toEqual(['markComplete', 'replace:/(tabs)']);
  });

  it('Back goes back', async () => {
    await render(<ReadyRoute />);
    readyProps.onBack();
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
