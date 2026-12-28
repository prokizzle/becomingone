jest.mock('@react-native-async-storage/async-storage', () => {
  const items = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: async (k: string) => items.get(k) ?? null,
      setItem: async (k: string, v: string) => void items.set(k, v),
      getAllKeys: async () => [...items.keys()],
      multiGet: async (keys: string[]) => keys.map((k) => [k, items.get(k) ?? null]),
      multiRemove: async (keys: string[]) => keys.forEach((k) => items.delete(k)),
      __items: items,
    },
  };
});

import AsyncStorage from '@react-native-async-storage/async-storage';

import config from '../../meditation.config';
import { APP_LOG_PREFIX, appPracticeLog } from './appLog';

const items = (AsyncStorage as unknown as { __items: Map<string, string> }).__items;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => items.clear());

describe("the app's device practice log", () => {
  it('keys its records under the storage namespace', () => {
    expect(config.storageNamespace).toBe('helloworld');
    expect(APP_LOG_PREFIX).toBe(`${config.storageNamespace}:log-v1:`);
    expect(APP_LOG_PREFIX).toBe('helloworld:log-v1:');
  });

  it('keeps a session on the phone under its own prefix, and clearAll removes only its keys', async () => {
    items.set('another-app:key', 'kept');
    await appPracticeLog.recordSession({ lessonId: 'lesson-1', durationSeconds: 60, completed: true, clientSessionId: 'c1' });
    expect([...items.keys()]).toContain(`${APP_LOG_PREFIX}session:c1`);
    await appPracticeLog.clearAll();
    expect([...items.keys()]).toEqual(['another-app:key']);
  });

  it('logs an unreadable record by its message only', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    items.set(`${APP_LOG_PREFIX}session:bad`, 'not json');
    const unsubscribe = appPracticeLog.subscribeFinishedLessons(() => undefined);
    await flush();
    unsubscribe();
    expect(warn).toHaveBeenCalledWith('[practiceLog]', 'Unreadable practice log record skipped');
    warn.mockRestore();
  });
});
