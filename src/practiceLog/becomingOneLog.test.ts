const mockCapture = jest.fn();
jest.mock('@sentry/react-native', () => ({ captureException: (...args: unknown[]) => mockCapture(...args) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid-1' }));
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

import { BECOMINGONE_LOG_PREFIX, becomingOnePracticeLog } from './becomingOneLog';

const items = (AsyncStorage as unknown as { __items: Map<string, string> }).__items;

describe("BecomingOne's device practice log (BOI-42)", () => {
  it('keeps a reflection on the phone under its own prefix, and clearAll removes it', async () => {
    const id = await becomingOnePracticeLog.saveReflection({ lessonId: 'lesson-1', body: 'Noticed.', moods: [] });
    expect(id).toBe('uuid-1');
    expect([...items.keys()]).toEqual([`${BECOMINGONE_LOG_PREFIX}reflection:uuid-1`]);
    await becomingOnePracticeLog.clearAll();
    expect(items.size).toBe(0);
  });

  it('reports an unreadable record to Sentry by its message only', async () => {
    items.set(`${BECOMINGONE_LOG_PREFIX}reflection:bad`, 'not json');
    const unsub = await becomingOnePracticeLog.subscribePlayedLessons(() => undefined);
    unsub();
    expect(mockCapture).toHaveBeenCalledWith(new Error('Unreadable BecomingOne practice log record skipped'), {
      tags: { area: 'practiceLog' },
    });
  });
});
