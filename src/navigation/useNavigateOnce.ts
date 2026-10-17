import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

/**
 * One navigation per visit to a screen (BOI-30). router.push always adds a screen, and the
 * onboarding stack fades for 220 ms, so a second tap before the next step covers this one would
 * stack that step twice (or, on Back, pop two). The first call runs; later calls are dropped
 * until the screen is focused again, which is when the person has come back to it.
 */
export function useNavigateOnce(): <T>(navigate: () => T) => T | undefined {
  const navigated = useRef(false);
  useFocusEffect(
    useCallback(() => {
      navigated.current = false;
    }, []),
  );
  // Returns what `navigate` returns, so a caller can still await an async navigation.
  return useCallback(<T,>(navigate: () => T): T | undefined => {
    if (navigated.current) return undefined;
    navigated.current = true;
    return navigate();
  }, []);
}
