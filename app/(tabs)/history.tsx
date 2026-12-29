import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useMeditations, useSingleMeditations } from '../../src/data/catalogHooks';
import { appPracticeLog } from '../../src/practiceLog/appLog';
import type { StoredSession } from '../../src/practiceLog/deviceLog';
import { History } from '../../src/screens/History';
import { buildCalendar, computeStats, recentEntries } from '../../src/screens/historyData';
import { useLocalDay } from '../../src/time/useLocalDay';

/** How many sessions the Recent list shows. */
const RECENT_COUNT = 5;

/** Every session in the practice log, newest first, following each change. */
function useLoggedSessions(): StoredSession[] {
  const [sessions, setSessions] = useState<StoredSession[]>([]);
  useEffect(() => appPracticeLog.subscribeRecentSessions(Number.POSITIVE_INFINITY, setSessions), []);
  return sessions;
}

export default function HistoryRoute() {
  const sessions = useLoggedSessions();
  const meditationsResult = useMeditations();
  const singlesResult = useSingleMeditations();
  // The tab stays mounted: the day in the deps makes the streak and today's cell turn at midnight.
  const today = useLocalDay();

  const titles = useMemo(() => {
    const map = new Map<string, string>();
    for (const result of [meditationsResult, singlesResult]) {
      if (result.status === 'ready') for (const m of result.data) map.set(m.id, m.title);
    }
    return map;
  }, [meditationsResult, singlesResult]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `today` re-runs this at local midnight; the body reads the clock.
  const props = useMemo(() => {
    const now = new Date();
    return {
      stats: computeStats(sessions, now),
      calendar: buildCalendar(sessions, now),
      recent: recentEntries(sessions, (id) => titles.get(id), RECENT_COUNT),
    };
  }, [sessions, titles, today]);

  return <History {...props} onOpenSettings={() => router.push('/settings')} />;
}
