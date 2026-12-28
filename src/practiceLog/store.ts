/**
 * Where the app records each finished session. The app keeps its practice log on the phone, in a
 * device store that registers here at startup, so the session lifecycle never imports the storage
 * it uses.
 */
export interface PracticeSessionInput {
  lessonId: string;
  durationSeconds: number;
  completed: boolean;
  clientSessionId: string;
}

export interface PracticeLogStore {
  /** Records a finished session once per clientSessionId; resolves once it is stored. */
  recordSession(input: PracticeSessionInput): Promise<void>;
}

let registered: PracticeLogStore | null = null;

/** Registers the app's device store before any screen mounts; null unregisters it (tests). */
export function setPracticeLogStore(store: PracticeLogStore | null): void {
  registered = store;
}

/** The registered device store. Throws when none is registered. */
export function practiceLogStore(): PracticeLogStore {
  if (!registered) throw new Error('No practice log store is registered for this app.');
  return registered;
}
