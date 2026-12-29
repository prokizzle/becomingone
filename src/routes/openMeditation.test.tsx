// A single meditation (Library) and a course lesson open the meditation's page, where its length
// is picked before it plays, rather than starting at once.
import type { Course, Meditation } from '@prokizzle/meditation-catalog';
import React from 'react';

import LibraryRoute from '../../app/(tabs)/library';
import CourseRoute from '../../app/course/[id]';
import { getByLabel, press, render, settle } from '../testing/render.testutil';

const mockPush = jest.fn();
const mockBegin = jest.fn();

const mockLesson = (id: string, title: string): Meditation => ({
  id,
  title,
  theme: 'breath',
  hasChunks: false,
  duration: 300,
  audioUrl: `https://catalog.example/${id}.mp3`,
});
const MOCK_SINGLE = mockLesson('single-1', 'Arriving');
const MOCK_LESSON_1 = mockLesson('course-1-lesson-1', 'First steps');
const MOCK_COURSE: Course = { id: 'course-1', title: 'A course', meditationIds: [MOCK_LESSON_1.id] } as Course;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: (href: string) => mockPush(href), back: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'course-1' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../wiring', () => ({ playbackStore: () => false }));
jest.mock('../player/beginSession', () => ({ beginSession: (...args: unknown[]) => mockBegin(...args) }));
jest.mock('../practiceLog/PlayedLessonsProvider', () => ({ usePlayedLessonIds: () => new Set<string>() }));
jest.mock('../data/catalogHooks', () => ({
  useCourses: () => ({ status: 'ready', data: [MOCK_COURSE] }),
  useMeditations: () => ({ status: 'ready', data: [MOCK_SINGLE, MOCK_LESSON_1] }),
  useSingleMeditations: () => ({ status: 'ready', data: [MOCK_SINGLE] }),
  useCourseDetail: () => ({ status: 'ready', data: { course: MOCK_COURSE, lessons: [MOCK_LESSON_1] } }),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('opening a meditation', () => {
  it('a Library single opens its page', async () => {
    const screen = await render(<LibraryRoute />);
    await settle();
    await press(getByLabel(screen, 'Arriving, 5 min'));
    expect(mockPush).toHaveBeenCalledWith('/meditation/single-1');
    expect(mockBegin).not.toHaveBeenCalled();
  });

  it('a course lesson opens its page', async () => {
    const screen = await render(<CourseRoute />);
    await settle();
    await press(getByLabel(screen, 'Lesson 1, First steps, 5 min, up next'));
    expect(mockPush).toHaveBeenCalledWith('/meditation/course-1-lesson-1');
    expect(mockBegin).not.toHaveBeenCalled();
  });
});
