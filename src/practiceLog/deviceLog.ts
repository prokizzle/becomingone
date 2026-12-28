import { isId, newestFirst, readSession, type StoredSession } from './records';

export type { StoredSession } from './records';

/** What the app records for each finished session. */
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

/**
 * A device practice log: the session history kept on this phone, one AsyncStorage record per
 * finished session, never on a server. The app passes its own key prefix and the prefixes "Start
 * fresh" clears. The storage is injected so this runs under jest.
 */

/** Extra loads after a failed refresh, so one storage hiccup does not leave a stale list. */
const MAX_REFRESH_RETRIES = 2;

/** The storage keys of one app's log, under `logPrefix` (for example 'helloworld:log-v1:'). */
export function practiceLogKeys(logPrefix: string) {
  const sessionPrefix = `${logPrefix}session:`;
  return {
    sessionPrefix,
    sessionKey: (clientSessionId: string) => `${sessionPrefix}${clientSessionId}`,
  };
}

/** The slice of AsyncStorage the store uses. */
export interface LogStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
  multiGet(keys: readonly string[]): Promise<readonly (readonly [string, string | null])[]>;
  multiRemove(keys: readonly string[]): Promise<void>;
}

export interface DevicePracticeLogDeps {
  storage: LogStorage;
  now: () => Date;
  /** Told about an unreadable record or a failed load. Never given record content. */
  report: (error: Error) => void;
  /** This app's log key prefix, for example 'helloworld:log-v1:'. */
  logPrefix: string;
  /** Every key prefix clearAll removes: the log's and the app's other on-phone practice data. */
  clearPrefixes: readonly string[];
}

export interface DevicePracticeLog extends PracticeLogStore {
  /**
   * The lesson ids with a completed session on this phone, soon after subscribing and after every
   * change, until unsubscribed.
   */
  subscribeFinishedLessons(onChange: (lessonIds: ReadonlySet<string>) => void): () => void;
  /**
   * The newest `limit` sessions, newest first, soon after subscribing and after every change, until
   * unsubscribed. Pass Infinity for every session.
   */
  subscribeRecentSessions(limit: number, onChange: (sessions: StoredSession[]) => void): () => void;
  /** Deletes every key under clearPrefixes on this phone. */
  clearAll(): Promise<void>;
}

function isValidSession(input: PracticeSessionInput): boolean {
  return (
    isId(input.clientSessionId) &&
    isId(input.lessonId) &&
    Number.isFinite(input.durationSeconds) &&
    input.durationSeconds >= 0 &&
    typeof input.completed === 'boolean'
  );
}

export function createDevicePracticeLog(deps: DevicePracticeLogDeps): DevicePracticeLog {
  const { storage, report } = deps;
  const { sessionPrefix: SESSION_PREFIX, sessionKey } = practiceLogKeys(deps.logPrefix);
  const unreadable = () => new Error('Unreadable practice log record skipped');
  const listeners = new Set<() => void>();
  let writes: Promise<unknown> = Promise.resolve();

  /** Writes run one at a time, so two deliveries of one finish cannot both write. */
  function serial<T>(task: () => Promise<T>): Promise<T> {
    const run = writes.catch(() => undefined).then(task);
    writes = run;
    return run;
  }

  function notify() {
    // A copy: a listener may unsubscribe while the others are told.
    for (const listener of [...listeners]) listener();
  }

  async function loadSessions(): Promise<StoredSession[]> {
    const keys = (await storage.getAllKeys()).filter((k) => k.startsWith(SESSION_PREFIX));
    const entries = await storage.multiGet(keys);
    const out: StoredSession[] = [];
    for (const [key, raw] of entries) {
      if (raw === null) continue;
      const record = readSession(key.slice(SESSION_PREFIX.length), raw);
      if (record) out.push(record);
      else report(unreadable());
    }
    return out.sort(newestFirst);
  }

  /**
   * Loads now, then again after every change, until unsubscribed. Only the newest load emits. The
   * listener is added before the first load, so a save that lands during it is not missed. A failed
   * load is reported and retried a bounded number of times.
   */
  function subscribe(emit: (sessions: StoredSession[]) => void): () => void {
    let active = true;
    let latest = 0;
    const refresh = (retriesLeft: number) => {
      const ticket = ++latest;
      loadSessions().then(
        (sessions) => {
          if (active && ticket === latest) emit(sessions);
        },
        (err: unknown) => {
          report(err instanceof Error ? err : new Error('Practice log refresh failed'));
          // An older load that finished meanwhile was dropped for this one, so its list would stay
          // showing. Load again. A newer load in flight emits by itself.
          if (active && ticket === latest && retriesLeft > 0) refresh(retriesLeft - 1);
        },
      );
    };
    const listener = () => refresh(MAX_REFRESH_RETRIES);
    listeners.add(listener);
    refresh(MAX_REFRESH_RETRIES);
    return () => {
      active = false;
      listeners.delete(listener);
    };
  }

  return {
    recordSession(input: PracticeSessionInput) {
      if (!isValidSession(input)) return Promise.reject(new Error('This session cannot be recorded.'));
      const key = sessionKey(input.clientSessionId);
      const write = serial(async () => {
        const existing = await storage.getItem(key);
        if (existing !== null) {
          if (readSession(input.clientSessionId, existing)) return false;
          report(unreadable());
        }
        const record: StoredSession = {
          clientSessionId: input.clientSessionId,
          lessonId: input.lessonId,
          durationSeconds: Math.round(input.durationSeconds),
          completed: input.completed,
          createdAt: deps.now().toISOString(),
        };
        await storage.setItem(key, JSON.stringify(record));
        return true;
      });
      // A new record tells the subscribers; a repeat delivery does not.
      return write.then((written) => {
        if (written) notify();
      });
    },

    subscribeFinishedLessons(onChange) {
      return subscribe((sessions) =>
        onChange(new Set(sessions.filter((s) => s.completed).map((s) => s.lessonId))),
      );
    },

    subscribeRecentSessions(limit, onChange) {
      return subscribe((sessions) => onChange(sessions.slice(0, Math.max(0, limit))));
    },

    async clearAll() {
      await serial(async () => {
        const keys = (await storage.getAllKeys()).filter((k) =>
          deps.clearPrefixes.some((prefix) => k.startsWith(prefix)),
        );
        await storage.multiRemove(keys);
      });
      notify();
    },
  };
}
