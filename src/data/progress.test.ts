// The progress helpers, ported from the old catalog folder, plus the sequentialCourses switch.
import {
  computeCourseLocks,
  computeLessonStatuses,
  countDoneInCourse,
  isCourseFullyPlayed,
  pickTodayCardData,
  publishedMillis,
  sortCoursesForLibrary,
} from './progress';
import config from '../../meditation.config';

// ---- ported from computeCourseLocks.test.ts

interface TestCourse {
  id: string;
  meditationIds: readonly string[];
}

describe('isCourseFullyPlayed', () => {
  it('returns true when every meditation is in the played set', () => {
    expect(isCourseFullyPlayed(['a', 'b'], new Set(['a', 'b']))).toBe(true);
  });

  it('returns false when at least one lesson is unplayed', () => {
    expect(isCourseFullyPlayed(['a', 'b'], new Set(['a']))).toBe(false);
  });

  it('returns true for an empty course so it never blocks downstream courses', () => {
    expect(isCourseFullyPlayed([], new Set())).toBe(true);
  });
});

describe('computeCourseLocks', () => {
  it('always unlocks the first course in the list', () => {
    const courses: TestCourse[] = [
      { id: 'a', meditationIds: ['a1'] },
      { id: 'b', meditationIds: ['b1'] },
    ];
    const locks = computeCourseLocks(courses, new Set());
    expect(locks).toEqual([false, true]);
  });

  it('unlocks the next course once the previous one is fully played', () => {
    const courses: TestCourse[] = [
      { id: 'a', meditationIds: ['a1', 'a2'] },
      { id: 'b', meditationIds: ['b1'] },
      { id: 'c', meditationIds: ['c1'] },
    ];
    const locks = computeCourseLocks(courses, new Set(['a1', 'a2']));
    expect(locks).toEqual([false, false, true]);
  });

  it('unlocks every course once the user has played every lesson', () => {
    const courses: TestCourse[] = [
      { id: 'a', meditationIds: ['a1'] },
      { id: 'b', meditationIds: ['b1'] },
      { id: 'c', meditationIds: ['c1'] },
    ];
    const played = new Set(['a1', 'b1', 'c1']);
    expect(computeCourseLocks(courses, played)).toEqual([false, false, false]);
  });

  it('treats an empty intermediate course as completed so it does not block the rest', () => {
    const courses: TestCourse[] = [
      { id: 'a', meditationIds: ['a1'] },
      { id: 'empty', meditationIds: [] },
      { id: 'c', meditationIds: ['c1'] },
    ];
    const locks = computeCourseLocks(courses, new Set(['a1']));
    expect(locks).toEqual([false, false, false]);
  });

  it('returns an empty array for an empty course list', () => {
    expect(computeCourseLocks([], new Set())).toEqual([]);
  });
});

describe('computeCourseLocks and config.library.sequentialCourses', () => {
  const courses: TestCourse[] = [
    { id: 'a', meditationIds: ['a1'] },
    { id: 'b', meditationIds: ['b1'] },
    { id: 'c', meditationIds: ['c1'] },
  ];

  it('sequentialCourses false unlocks every course', () => {
    expect(computeCourseLocks(courses, new Set(), false)).toEqual([false, false, false]);
  });

  it('sequentialCourses true locks each course behind the one before', () => {
    expect(computeCourseLocks(courses, new Set(), true)).toEqual([false, true, true]);
  });

  it('reads the switch from meditation.config.js by default', () => {
    const sequential = config.library.sequentialCourses;
    expect(computeCourseLocks(courses, new Set())).toEqual(
      sequential ? [false, true, true] : [false, false, false],
    );
  });
});

// ---- ported from lessonProgress.test.ts

describe('computeLessonStatuses', () => {
  it('marks every lesson as current/lock when nothing is played', () => {
    expect(computeLessonStatuses(['a', 'b', 'c'], new Set())).toEqual([
      'current',
      'lock',
      'lock',
    ]);
  });

  it('marks played lessons as done and the next as current', () => {
    expect(computeLessonStatuses(['a', 'b', 'c'], new Set(['a']))).toEqual([
      'done',
      'current',
      'lock',
    ]);
  });

  it('handles a gap — played first and third with second still current', () => {
    // Even though c is in the played set, b appears first in array order
    // so b is the next "current" and c remains 'done'.
    expect(computeLessonStatuses(['a', 'b', 'c'], new Set(['a', 'c']))).toEqual([
      'done',
      'current',
      'done',
    ]);
  });

  it('marks every lesson as done when all are played', () => {
    expect(computeLessonStatuses(['a', 'b'], new Set(['a', 'b']))).toEqual([
      'done',
      'done',
    ]);
  });

  it('returns an empty array for an empty course', () => {
    expect(computeLessonStatuses([], new Set(['a']))).toEqual([]);
  });
});

describe('countDoneInCourse', () => {
  it('returns 0 when nothing is played', () => {
    expect(countDoneInCourse(['a', 'b', 'c'], new Set())).toBe(0);
  });

  it('counts only meditationIds that appear in the played set', () => {
    expect(countDoneInCourse(['a', 'b', 'c'], new Set(['a', 'c', 'x']))).toBe(2);
  });

  it('returns total when every lesson is played', () => {
    expect(countDoneInCourse(['a', 'b'], new Set(['a', 'b']))).toBe(2);
  });

  it('returns 0 for an empty course', () => {
    expect(countDoneInCourse([], new Set(['a']))).toBe(0);
  });
});

// ---- ported from pickTodayCardData.test.ts

interface TodayCourse {
  id: string;
  title: string;
  meditationIds: readonly string[];
  order?: number;
  publishedAt?: { toMillis: () => number };
}

interface TestMeditation {
  id: string;
  title: string;
  duration: number;
  theme?: string;
}

function makeMap(meds: TestMeditation[]): Map<string, TestMeditation> {
  const m = new Map<string, TestMeditation>();
  for (const med of meds) m.set(med.id, med);
  return m;
}

describe('pickTodayCardData', () => {
  it('returns the first lesson of the first-ordered course when nothing is played', () => {
    const courses: TodayCourse[] = [
      { id: 'cB', title: 'B', meditationIds: ['b1'], order: 1 },
      { id: 'cA', title: 'A', meditationIds: ['a1', 'a2', 'a3'], order: 0 },
    ];
    const meds = makeMap([
      { id: 'a1', title: 'Arriving', duration: 720, theme: 'calm' },
      { id: 'a2', title: 'a2', duration: 600 },
      { id: 'a3', title: 'a3', duration: 600 },
      { id: 'b1', title: 'b1', duration: 600 },
    ]);
    const card = pickTodayCardData(courses, meds, new Set());
    expect(card).toEqual({
      lessonId: 'a1',
      title: 'Arriving',
      durationMin: 12,
      theme: 'calm',
      courseId: 'cA',
      courseTitle: 'A',
      lessonIndex: 0,
      lessonsTotal: 3,
      lessonsDone: 0,
    });
  });

  it('advances to the next unplayed lesson within the same course', () => {
    const courses: TodayCourse[] = [
      { id: 'cA', title: 'A', meditationIds: ['a1', 'a2', 'a3'], order: 0 },
    ];
    const meds = makeMap([
      { id: 'a1', title: 'a1', duration: 60 },
      { id: 'a2', title: 'a2', duration: 180 },
      { id: 'a3', title: 'a3', duration: 300 },
    ]);
    const card = pickTodayCardData(courses, meds, new Set(['a1']));
    expect(card?.lessonId).toBe('a2');
    expect(card?.lessonIndex).toBe(1);
    expect(card?.lessonsDone).toBe(1);
    expect(card?.durationMin).toBe(3);
  });

  it('jumps to the next course when the current one is fully reflected', () => {
    const courses: TodayCourse[] = [
      { id: 'cA', title: 'A', meditationIds: ['a1'], order: 0 },
      { id: 'cB', title: 'B', meditationIds: ['b1', 'b2'], order: 1 },
    ];
    const meds = makeMap([
      { id: 'a1', title: 'a1', duration: 60 },
      { id: 'b1', title: 'b1', duration: 120 },
      { id: 'b2', title: 'b2', duration: 240 },
    ]);
    const card = pickTodayCardData(courses, meds, new Set(['a1']));
    expect(card?.lessonId).toBe('b1');
    expect(card?.courseTitle).toBe('B');
    expect(card?.lessonIndex).toBe(0);
    expect(card?.lessonsTotal).toBe(2);
    expect(card?.lessonsDone).toBe(0);
  });

  it('falls back to the first lesson of the first course when every lesson is played', () => {
    const courses: TodayCourse[] = [
      { id: 'cA', title: 'A', meditationIds: ['a1', 'a2'], order: 0 },
    ];
    const meds = makeMap([
      { id: 'a1', title: 'a1', duration: 60 },
      { id: 'a2', title: 'a2', duration: 90 },
    ]);
    const card = pickTodayCardData(courses, meds, new Set(['a1', 'a2']));
    expect(card?.lessonId).toBe('a1');
    expect(card?.lessonsDone).toBe(2);
  });

  it('returns undefined when there are no courses', () => {
    expect(pickTodayCardData([], new Map(), new Set())).toBeUndefined();
  });

  it('skips lessons whose meditation document is missing from the map', () => {
    const courses: TodayCourse[] = [
      { id: 'cA', title: 'A', meditationIds: ['ghost', 'real'], order: 0 },
    ];
    const meds = makeMap([{ id: 'real', title: 'Real', duration: 60 }]);
    const card = pickTodayCardData(courses, meds, new Set());
    expect(card?.lessonId).toBe('real');
  });

  it('clamps very short durations to a 1-minute label', () => {
    const courses: TodayCourse[] = [
      { id: 'cA', title: 'A', meditationIds: ['a1'], order: 0 },
    ];
    const meds = makeMap([{ id: 'a1', title: 'a1', duration: 12 }]);
    const card = pickTodayCardData(courses, meds, new Set());
    expect(card?.durationMin).toBe(1);
  });
});

// ---- ported from sortCoursesForLibrary.test.ts

interface SortCourse {
  id: string;
  order?: number;
  publishedAt?: { toMillis?: () => number; seconds?: number };
}

describe('sortCoursesForLibrary', () => {
  it('sorts by editorial `order` ascending regardless of publishedAt', () => {
    const courses: SortCourse[] = [
      { id: 'c-order-2', order: 2, publishedAt: { toMillis: () => 100 } },
      { id: 'c-order-0', order: 0, publishedAt: { toMillis: () => 999 } },
      { id: 'c-order-1', order: 1, publishedAt: { toMillis: () => 500 } },
    ];
    expect(sortCoursesForLibrary(courses).map((c) => c.id)).toEqual([
      'c-order-0',
      'c-order-1',
      'c-order-2',
    ]);
  });

  it('falls back to publishedAt ascending when orders tie', () => {
    const courses: SortCourse[] = [
      { id: 'late', order: 0, publishedAt: { toMillis: () => 2000 } },
      { id: 'early', order: 0, publishedAt: { toMillis: () => 1000 } },
    ];
    expect(sortCoursesForLibrary(courses).map((c) => c.id)).toEqual(['early', 'late']);
  });

  it('falls back to publishedAt when both courses lack an order', () => {
    const courses: SortCourse[] = [
      { id: 'b', publishedAt: { toMillis: () => 200 } },
      { id: 'a', publishedAt: { toMillis: () => 100 } },
    ];
    expect(sortCoursesForLibrary(courses).map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('sorts unordered courses to the end behind explicitly-ordered ones', () => {
    const courses: SortCourse[] = [
      { id: 'no-order' },
      { id: 'ordered', order: 5 },
    ];
    expect(sortCoursesForLibrary(courses).map((c) => c.id)).toEqual(['ordered', 'no-order']);
  });

  it('matches the production data: Foundations(0) → Deepening(2) → Body(3)', () => {
    // Mirrors the actual BO Firestore docs at time of writing: editorial
    // `order` puts Foundations first even though its publishedAt is the
    // latest of the three (08:48 vs 04:29 / 04:48 the same day).
    const courses: SortCourse[] = [
      { id: 'wisdom-of-body', order: 3, publishedAt: { toMillis: () => 448 } },
      { id: 'deepening', order: 2, publishedAt: { toMillis: () => 429 } },
      { id: 'foundations', order: 0, publishedAt: { toMillis: () => 848 } },
    ];
    expect(sortCoursesForLibrary(courses).map((c) => c.id)).toEqual([
      'foundations',
      'deepening',
      'wisdom-of-body',
    ]);
  });

  it('does not mutate the input', () => {
    const courses: SortCourse[] = [
      { id: 'b', order: 1 },
      { id: 'a', order: 0 },
    ];
    const original = courses.map((c) => c.id);
    sortCoursesForLibrary(courses);
    expect(courses.map((c) => c.id)).toEqual(original);
  });
});

// ---- ported from publishedMillis.test.ts

describe('publishedMillis', () => {
  it('returns MAX_SAFE_INTEGER when publishedAt is absent', () => {
    expect(publishedMillis({})).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('prefers toMillis() when available', () => {
    expect(publishedMillis({ publishedAt: { toMillis: () => 1_700_000_000_000 } })).toBe(
      1_700_000_000_000,
    );
  });

  it('falls back to seconds * 1000 when toMillis is unavailable', () => {
    expect(publishedMillis({ publishedAt: { seconds: 1_700_000_000 } })).toBe(
      1_700_000_000_000,
    );
  });

  it('returns MAX_SAFE_INTEGER when both toMillis and seconds are missing', () => {
    expect(publishedMillis({ publishedAt: {} })).toBe(Number.MAX_SAFE_INTEGER);
  });
});
