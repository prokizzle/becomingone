import { useEffect, useState } from 'react';
import { getDocs } from '@react-native-firebase/firestore';
import { usePlayedLessonIds } from './usePlayedLessonIds';
import { useRecentReflections } from './useRecentReflections';
import { useNextUnplayedMeditation } from './useNextUnplayedMeditation';

// Practice data comes from the practice log on the phone in both apps (SAT-135, BOI-42), on either
// backend; only the next-lesson catalog still comes from Firestore on the Firebase path.
const mockSubscribePlayed = jest.fn();
const mockSubscribeRecent = jest.fn();
jest.mock('react', () => ({ useEffect: jest.fn(), useState: jest.fn() }));
jest.mock('./auth', () => ({ ensureAnonymousAuth: async () => ({ uid: 'user-id' }) }));
jest.mock('../supabase/config', () => ({ USE_SUPABASE: false, USE_FIREBASE_CATALOG: true, CATALOG_SOURCE: 'firebase' }));
jest.mock('../supabase/content', () => ({}));
jest.mock('../practiceLog/router', () => ({
  subscribePlayedLessons: (cb: unknown) => mockSubscribePlayed(cb),
  subscribeRecentReflections: (limit: number, cb: unknown) => mockSubscribeRecent(limit, cb),
}));
jest.mock('@react-native-firebase/firestore', () => ({
  getDocs: jest.fn(async () => ({ docs: [] })),
}));
jest.mock('./firestore', () => ({ coursesCollection: () => 'courses' }));

const flush = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

it.each([usePlayedLessonIds, useRecentReflections, useNextUnplayedMeditation])(
  '%p reads the practice log on the phone and cleans up the subscription', async (hook) => {
    const update = jest.fn();
    const unsubscribe = jest.fn();
    let emit: (value: unknown) => void = () => undefined;
    mockSubscribePlayed.mockImplementation(async (cb: (v: unknown) => void) => {
      emit = cb;
      return unsubscribe;
    });
    mockSubscribeRecent.mockImplementation(async (_limit: number, cb: (v: unknown) => void) => {
      emit = cb;
      return unsubscribe;
    });
    jest.mocked(useState).mockReturnValue([{}, update]);
    hook();
    const effect = jest.mocked(useEffect).mock.calls.at(-1)![0];
    const cleanup = effect();
    await flush();
    if (hook === useRecentReflections) expect(mockSubscribeRecent).toHaveBeenLastCalledWith(5, expect.any(Function));
    if (hook === useNextUnplayedMeditation) expect(getDocs).toHaveBeenCalledWith('courses');
    const records = [{ id: 'reflection-id', lessonId: 'lesson' }];
    emit(hook === useRecentReflections ? records : new Set(['lesson']));
    const stored = (result: unknown) => (hook === useNextUnplayedMeditation ? result : { key: undefined, result });
    const expected = new Map<unknown, unknown>([
      [usePlayedLessonIds, new Set(['lesson'])],
      [useRecentReflections, records],
      [useNextUnplayedMeditation, undefined],
    ]);
    expect(update).toHaveBeenLastCalledWith(stored({ status: 'ready', data: expected.get(hook) }));
    if (typeof cleanup === 'function') cleanup();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    update.mockClear();
    emit(new Set());
    expect(update).not.toHaveBeenCalled();
  },
);
