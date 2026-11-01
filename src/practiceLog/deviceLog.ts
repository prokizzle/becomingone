import type {
  PracticeLogStore,
  PracticeReflectionInput,
  PracticeSessionInput,
} from './store';
import {
  isId,
  isMoods,
  newestFirst,
  readReflection,
  readSession,
  toRecord,
  MAX_BODY,
  type StoredReflection,
  type StoredSession,
} from './records';

/**
 * A device practice log (SAT-135, Shanks; BOI-42, BecomingOne): reflections and session history kept
 * on this phone, one AsyncStorage record per entry, never on a server. Records are device-wide, not
 * keyed by account. Each app passes its own key prefix and the prefixes "Delete my data" clears. The
 * storage is injected so this runs under jest.
 */

/** Extra loads after a failed refresh, so one storage hiccup does not leave a stale list. */
const MAX_REFRESH_RETRIES = 2;

/** The storage keys of one app's log, under `logPrefix` (for example 'shanks-log-v1:'). */
export function practiceLogKeys(logPrefix: string) {
  const reflectionPrefix = `${logPrefix}reflection:`;
  const sessionPrefix = `${logPrefix}session:`;
  return {
    reflectionPrefix,
    sessionPrefix,
    reflectionKey: (id: string) => `${reflectionPrefix}${id}`,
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
  newId: () => string;
  now: () => Date;
  /** Told about an unreadable record or a failed refresh. Never given record content. */
  report: (error: Error) => void;
  /** This app's log key prefix, for example 'shanks-log-v1:'. */
  logPrefix: string;
  /** Every key prefix clearAll removes: the log's and the app's other on-phone practice data. */
  clearPrefixes: readonly string[];
  /** Names the app in the unreadable-record message. */
  appName: string;
}

export interface DevicePracticeLog extends PracticeLogStore {
  /** Deletes every key under clearPrefixes on this phone. */
  clearAll(): Promise<void>;
  /**
   * The lesson ids with a completed session on this phone (a finished meditation or talk), now and
   * after every change, until unsubscribed. SAT-147 reads a finished talk from it.
   */
  subscribeFinishedLessons(onChange: (lessonIds: ReadonlySet<string>) => void): Promise<() => void>;
}

export function createDevicePracticeLog(deps: DevicePracticeLogDeps): DevicePracticeLog {
  const { storage, report } = deps;
  const {
    reflectionPrefix: REFLECTION_PREFIX,
    sessionPrefix: SESSION_PREFIX,
    reflectionKey,
    sessionKey,
  } = practiceLogKeys(deps.logPrefix);
  const unreadable = () => new Error(`Unreadable ${deps.appName} practice log record skipped`);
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

  async function loadReflections(): Promise<StoredReflection[]> {
    const keys = (await storage.getAllKeys()).filter((k) => k.startsWith(REFLECTION_PREFIX));
    const entries = await storage.multiGet(keys);
    const out: StoredReflection[] = [];
    for (const [key, raw] of entries) {
      if (raw === null) continue;
      const record = readReflection(key.slice(REFLECTION_PREFIX.length), raw);
      if (record) out.push(record);
      else report(unreadable());
    }
    return out.sort(newestFirst);
  }

  async function loadFinishedLessons(): Promise<ReadonlySet<string>> {
    const keys = (await storage.getAllKeys()).filter((k) => k.startsWith(SESSION_PREFIX));
    const entries = await storage.multiGet(keys);
    const out = new Set<string>();
    for (const [key, raw] of entries) {
      if (raw === null) continue;
      const record = readSession(key.slice(SESSION_PREFIX.length), raw);
      if (!record) report(unreadable());
      else if (record.completed) out.add(record.lessonId);
    }
    return out;
  }

  /**
   * Emits now, then again after every change, until unsubscribed. Only the newest load emits. The
   * listener is added before the first load, so a save that lands during it is not missed.
   */
  async function subscribe<T>(load: () => Promise<T>, emit: (records: T) => void): Promise<() => void> {
    let active = true;
    let latest = 0;
    const refresh = async (ticket: number) => {
      const records = await load();
      if (active && ticket === latest) emit(records);
    };
    const refreshAfterChange = (retriesLeft: number) => {
      const ticket = ++latest;
      refresh(ticket).catch((err: unknown) => {
        report(err instanceof Error ? err : new Error('Practice log refresh failed'));
        // An older load that finished meanwhile was dropped for this one, so its list would stay
        // showing. Load again, a bounded number of times. A newer load in flight emits by itself.
        if (active && ticket === latest && retriesLeft > 0) refreshAfterChange(retriesLeft - 1);
      });
    };
    const listener = () => refreshAfterChange(MAX_REFRESH_RETRIES);
    listeners.add(listener);
    const unsubscribe = () => {
      active = false;
      listeners.delete(listener);
    };
    try {
      await refresh(++latest);
    } catch (err) {
      unsubscribe();
      throw err;
    }
    return unsubscribe;
  }

  return {
    async saveReflection(input: PracticeReflectionInput) {
      if (!isId(input.lessonId) || input.body.length > MAX_BODY || !isMoods([...input.moods]))
        throw new Error('This reflection cannot be saved.');
      const record: StoredReflection = {
        id: deps.newId(),
        lessonId: input.lessonId,
        body: input.body,
        moods: [...input.moods],
        createdAt: deps.now().toISOString(),
      };
      await serial(() => storage.setItem(reflectionKey(record.id), JSON.stringify(record)));
      notify();
      return record.id;
    },

    recordSession(input: PracticeSessionInput) {
      if (
        !isId(input.clientSessionId) ||
        !isId(input.lessonId) ||
        !Number.isFinite(input.durationSeconds) ||
        input.durationSeconds < 0
      )
        return Promise.reject(new Error('This session cannot be recorded.'));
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
          completed: input.completed ?? true,
          createdAt: deps.now().toISOString(),
        };
        await storage.setItem(key, JSON.stringify(record));
        return true;
      });
      // A new record tells the finished-lesson subscribers (SAT-147); a repeat delivery does not.
      return write.then((written) => {
        if (written) notify();
      });
    },

    subscribePlayedLessons(onChange) {
      return subscribe(loadReflections, (records) => onChange(new Set(records.map((r) => r.lessonId))));
    },

    subscribeRecentReflections(limit, onChange) {
      return subscribe(loadReflections, (records) => onChange(records.slice(0, limit).map(toRecord)));
    },

    subscribeFinishedLessons(onChange) {
      return subscribe(loadFinishedLessons, onChange);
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
