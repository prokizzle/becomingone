import { Redirect } from 'expo-router';
import React, { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { LaunchRoute, OnboardingGate as Gate } from '../state/onboardingGate';
import { BO } from '../theme/tokens';
import { onboardingGate } from './onboardingGateInstance';

interface OnboardingGateProps {
  children: ReactNode;
  /** Injected in tests; the app uses its one gate. */
  gate?: Gate;
}

/**
 * Wraps the tabs (BOI-33). `/` matches `(tabs)/index`, so this is where launch decides: a fresh
 * install is redirected to onboarding; anyone who finished it, or who has a permanent account,
 * sees the tabs. While the flag is read the cream background shows, never Today.
 *
 * The redirect lives in the tabs layout rather than a root `app/index.tsx`: a root index competes
 * with `(tabs)/index` for `/` and the path stays `/` (checked with expo-router 56.2.10).
 */
export function OnboardingGate({ children, gate = onboardingGate }: OnboardingGateProps) {
  const [route, setRoute] = useState<LaunchRoute | null>(() => gate.cachedRoute());

  useEffect(() => {
    if (route !== null) return;
    let live = true;
    void gate.resolveLaunchRoute().then((next) => {
      if (live) setRoute(next);
    });
    return () => {
      live = false;
    };
  }, [gate, route]);

  if (route === null) {
    return <View testID="onboarding-gate-pending" style={{ flex: 1, backgroundColor: BO.bg }} />;
  }
  if (route === 'onboarding') return <Redirect href="/onboarding" />;
  return <>{children}</>;
}
