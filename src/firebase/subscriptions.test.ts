import { useEffect, useState } from 'react';
import { onSnapshot, query } from '@react-native-firebase/firestore';
import { usePlayedLessonIds } from './usePlayedLessonIds';
import { useRecentReflections } from './useRecentReflections';
import { useNextUnplayedMeditation } from './useNextUnplayedMeditation';

jest.mock('react', () => ({ useEffect: jest.fn(), useState: jest.fn() }));
jest.mock('./auth', () => ({ ensureAnonymousAuth: async () => ({ uid: 'user-id' }) }));
jest.mock('../supabase/config', () => ({ USE_SUPABASE: false }));
jest.mock('../supabase/reflections', () => ({}));
jest.mock('../supabase/content', () => ({}));
jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: () => ({}),
  collection: (_db: unknown, ...path: string[]) => ({ path }),
  onSnapshot: jest.fn(),
  query: jest.fn((...args) => ({ query: args })),
  orderBy: (...args: unknown[]) => ({ orderBy: args }),
  limit: (count: number) => ({ limit: count }),
  getDocs: async () => ({ docs: [] }),
}));

it.each([usePlayedLessonIds, useRecentReflections, useNextUnplayedMeditation])(
  '%p subscribes under the authenticated uid and cleans up the listener', async (hook) => {
    const update = jest.fn();
    const unsubscribe = jest.fn();
    jest.mocked(useState).mockReturnValue([{}, update]);
    jest.mocked(onSnapshot).mockReturnValue(unsubscribe);
    hook();
    const effect = jest.mocked(useEffect).mock.calls.at(-1)![0];
    const cleanup = effect();
    // Authentication and (for next lesson) the catalog read each await a promise.
    await Promise.resolve();
    await Promise.resolve();
    const [reference, receive, fail] = jest.mocked(onSnapshot).mock.calls.at(-1)!;
    const path = { path: ['users', 'user-id', 'reflections'] };
    if (hook === useRecentReflections) {
      expect(query).toHaveBeenCalledWith(path, { orderBy: ['createdAt', 'desc'] }, { limit: 5 });
    } else {
      expect(reference).toEqual(path);
    }
    const callback = receive as (snapshot: unknown) => void;
    callback({ docs: [{ id: 'reflection-id', data: () => ({ lessonId: 'lesson' }) }] });
    // The account-keyed hooks store each result with the key it was read for (BOI-33); none here.
    const stored = (result: unknown) => (hook === useNextUnplayedMeditation ? result : { key: undefined, result });
    expect(update).toHaveBeenLastCalledWith(stored({ status: 'ready', data:
      hook === usePlayedLessonIds ? new Set(['lesson']) :
      hook === useRecentReflections ? [{ id: 'reflection-id', lessonId: 'lesson' }] : undefined,
    }));
    const error = new Error('permission denied');
    (fail as unknown as (error: Error) => void)(error);
    expect(update).toHaveBeenLastCalledWith(stored({ status: 'error', error }));
    if (typeof cleanup === 'function') cleanup();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    update.mockClear();
    callback({ docs: [] });
    expect(update).not.toHaveBeenCalled();
  },
);
