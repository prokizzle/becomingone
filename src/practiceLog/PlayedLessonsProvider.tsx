import type React from 'react';
import { createContext, useContext, useEffect, useState } from 'react';

import { appPracticeLog } from './appLog';
import type { DevicePracticeLog } from './deviceLog';

/**
 * The lessons finished on this phone (a completed session in the practice log), shared from one
 * subscription at the root. Drives course progress, lock state, the Today card and mini player
 * visibility. Empty until the log's first load.
 */
const EMPTY: ReadonlySet<string> = new Set();
const PlayedLessonsContext = createContext<ReadonlySet<string> | null>(null);

interface PlayedLessonsProviderProps {
  children: React.ReactNode;
  /** The log to read; the app's own by default. Tests pass a fake. */
  log?: Pick<DevicePracticeLog, 'subscribeFinishedLessons'>;
}

export function PlayedLessonsProvider({ children, log = appPracticeLog }: PlayedLessonsProviderProps) {
  const [played, setPlayed] = useState<ReadonlySet<string>>(EMPTY);
  useEffect(() => log.subscribeFinishedLessons(setPlayed), [log]);
  return <PlayedLessonsContext.Provider value={played}>{children}</PlayedLessonsContext.Provider>;
}

/** The finished lesson ids. Throws outside <PlayedLessonsProvider> (a programming error). */
export function usePlayedLessonIds(): ReadonlySet<string> {
  const played = useContext(PlayedLessonsContext);
  if (!played) throw new Error('usePlayedLessonIds must be used inside <PlayedLessonsProvider>');
  return played;
}
