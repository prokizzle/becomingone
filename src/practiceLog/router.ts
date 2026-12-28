import { practiceLogStore, type PracticeSessionInput } from './store';

/**
 * Records a finished session in the registered practice log store. Rejects, never throws, when no
 * store is registered, so a caller's .catch sees the failure.
 */
export async function recordSession(input: PracticeSessionInput): Promise<void> {
  return practiceLogStore().recordSession(input);
}
