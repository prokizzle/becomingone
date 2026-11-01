import type React from 'react';
import { PlayedLessonIdsProvider } from './PlayedLessonIdsContext';
import { useAccountKey } from './useAccountKey';

/**
 * BecomingOne's root played-set provider (BOI-33): the shared provider keyed to the signed-in
 * account, so the set follows a sign-in, a sign-out or a merge. Shanks passes the same key to the
 * plain provider, which it also remounts per account (key={accountId}).
 */
export function AccountPlayedLessonIdsProvider({ children }: { children: React.ReactNode }) {
  return <PlayedLessonIdsProvider accountKey={useAccountKey()}>{children}</PlayedLessonIdsProvider>;
}
