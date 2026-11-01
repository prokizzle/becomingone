// Shared context for the user's set of played (reflected-on) lesson ids.
//
// Without this, every screen that needs the played set calls
// usePlayedLessonIds() independently, creating one Firestore onSnapshot
// listener per mount. This context hoists a single listener to the root
// layout and vends the result to the entire tree.
//
// Usage:
//   1. Wrap the root layout in <PlayedLessonIdsProvider>.
//   2. Replace `usePlayedLessonIds()` calls with `usePlayedLessonIdsCtx()`.

import type React from 'react';
import { createContext, useContext } from 'react';
import { usePlayedLessonIds } from './usePlayedLessonIds';
import type { Async } from './asyncResult';

type PlayedCtx = Async<ReadonlySet<string>>;

const PlayedLessonIdsContext = createContext<PlayedCtx | null>(null);

interface PlayedLessonIdsProviderProps {
  children: React.ReactNode;
  /**
   * useAccountKey(): the signed-in uid plus the merge version, so the set follows an account
   * switch, a sign-out or a merge (BOI-33). Both apps pass it; Shanks also remounts the provider
   * per account (key={accountId}).
   */
  accountKey?: string | null;
}

/**
 * Mount once at the root layout. Establishes a single Firestore
 * onSnapshot listener and makes the result available to all descendants
 * via usePlayedLessonIdsCtx().
 */
export function PlayedLessonIdsProvider({ children, accountKey }: PlayedLessonIdsProviderProps) {
  const value = usePlayedLessonIds(accountKey);
  return (
    <PlayedLessonIdsContext.Provider value={value}>
      {children}
    </PlayedLessonIdsContext.Provider>
  );
}

/**
 * Consume the shared played-set. Throws if used outside
 * <PlayedLessonIdsProvider> (programming error — not a runtime condition).
 */
export function usePlayedLessonIdsCtx(): PlayedCtx {
  const ctx = useContext(PlayedLessonIdsContext);
  if (!ctx) {
    throw new Error('usePlayedLessonIdsCtx must be used inside <PlayedLessonIdsProvider>');
  }
  return ctx;
}
