// Tab screens stay mounted, so a screen that reads "today" once keeps showing yesterday after
// midnight. useLocalDay gives such a screen the local day as a value that changes when the day
// does: a timer set for the next local midnight, and a check whenever the app comes back to the
// foreground (a suspended app runs no timers, so the midnight timer alone can miss the turn).
//
// It subscribes to AppState itself: the AppState wiring in src/wiring.ts is a one-shot
// `onceActive` for the playback kit, with no way to unsubscribe.
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { localDayKey, msUntilNextLocalDay } from './localDay';

/**
 * The local calendar day as `YYYY-MM-DD`. Put it in the deps of any memo or effect that reads the
 * current date, so the screen re-renders when the day turns over.
 */
export function useLocalDay(): string {
  const [day, setDay] = useState(() => localDayKey(Date.now()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Reads the clock, then sets the timer for the next midnight from that same reading. Setting
    // the same day again does not re-render.
    const refresh = () => {
      if (timer !== undefined) clearTimeout(timer);
      const now = Date.now();
      setDay(localDayKey(now));
      timer = setTimeout(refresh, msUntilNextLocalDay(now));
    };
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return day;
}
