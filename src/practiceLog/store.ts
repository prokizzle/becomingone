import type { ReflectionRecord } from '../firebase/reflections';

/**
 * Where an app keeps its practice log (SAT-135): the reflections a listener writes and the record of
 * each finished session. BecomingOne keeps them in its Supabase tables. Shanks keeps them on the
 * phone, in a store that lives in apps/shanks-awareness and registers here at startup, so this
 * shared code never imports the storage it uses.
 */
export interface PracticeReflectionInput {
  lessonId: string;
  body: string;
  moods: readonly string[];
}

export interface PracticeSessionInput {
  lessonId: string;
  durationSeconds: number;
  clientSessionId: string;
  completed?: boolean;
}

export interface PracticeLogStore {
  /** Saves a reflection and resolves with its id once it is stored. */
  saveReflection(input: PracticeReflectionInput): Promise<string>;
  /** Records a finished session once per clientSessionId; resolves once it is stored. */
  recordSession(input: PracticeSessionInput): Promise<void>;
  /** Calls onChange with every lesson id that has a reflection, now and after each change. */
  subscribePlayedLessons(onChange: (lessonIds: ReadonlySet<string>) => void): Promise<() => void>;
  /** Calls onChange with the newest `limit` reflections, newest first, now and after each change. */
  subscribeRecentReflections(
    limit: number,
    onChange: (records: readonly ReflectionRecord[]) => void,
  ): Promise<() => void>;
}

let registered: PracticeLogStore | null = null;

/** Registers the app's device store before any screen mounts; null unregisters it (tests). */
export function setPracticeLogStore(store: PracticeLogStore | null): void {
  registered = store;
}

/** The registered device store. Throws when none is registered, never falling back to the server. */
export function practiceLogStore(): PracticeLogStore {
  if (!registered) throw new Error('No practice log store is registered for this app.');
  return registered;
}
