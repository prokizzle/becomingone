import type { ReflectionRecord } from '../firebase/reflections';
import { PRACTICE_STORE } from '../supabase/config';
import * as remote from '../supabase/reflections';
import { practiceLogStore, type PracticeReflectionInput, type PracticeSessionInput } from './store';

/**
 * The practice-log switch (SAT-135). Device mode sends every reflection and session read and write
 * to the registered device store. Both apps run in device mode (BOI-42: `practiceStoreFor` always
 * returns 'device'), so the Supabase branch is unreachable. Callers import from here, never from
 * supabase/reflections directly.
 */
function onDevice(): boolean {
  return PRACTICE_STORE === 'device';
}

export async function saveReflection(input: PracticeReflectionInput): Promise<string> {
  return onDevice() ? practiceLogStore().saveReflection(input) : remote.saveReflection(input);
}

export async function recordSession(input: PracticeSessionInput): Promise<void> {
  return onDevice() ? practiceLogStore().recordSession(input) : remote.recordSession(input);
}

export async function subscribePlayedLessons(
  onChange: (lessonIds: ReadonlySet<string>) => void,
): Promise<() => void> {
  return onDevice()
    ? practiceLogStore().subscribePlayedLessons(onChange)
    : remote.subscribePlayedLessons(onChange);
}

export async function subscribeRecentReflections(
  limit: number,
  onChange: (records: readonly ReflectionRecord[]) => void,
): Promise<() => void> {
  return onDevice()
    ? practiceLogStore().subscribeRecentReflections(limit, onChange)
    : remote.subscribeRecentReflections(limit, onChange);
}
