import type { CatalogContent, Chunk, Course, Meditation } from '@prokizzle/meditation-catalog';
import { render, settle } from '../testing/render.testutil';
import type { AsyncResult } from './asyncResult';
import {
  useCourseDetail,
  useCourses,
  useMeditationDetail,
  useMeditations,
  useSingleMeditations,
} from './catalogHooks';

// An in-memory catalog stands in for the kit reader. `fakeContent.fail` makes every read reject,
// the way a reader with no network and no cache does.
const meditations: Meditation[] = [
  { id: 'm1', title: 'Arriving', theme: 'calm', hasChunks: false, duration: 300 },
  { id: 'm2', title: 'Settling', theme: 'calm', hasChunks: true, duration: 600 },
  { id: 'm3', title: 'Resting', theme: 'sleep', hasChunks: false, duration: 420 },
  { id: 'solo', title: 'On its own', theme: 'focus', hasChunks: false, duration: 240 },
];
const chunks: Chunk[] = [
  { id: 'm2-b', meditationId: 'm2', order: 1, function: 'body', text: '', audioUrl: 'https://x/b.mp3', duration: 200 },
  { id: 'm2-a', meditationId: 'm2', order: 0, function: 'intro', text: '', audioUrl: 'https://x/a.mp3', duration: 100 },
];
// Course order is m3 before m1: lessons must follow the course, not the catalog.
const courses: Course[] = [
  { id: 'c1', title: 'First steps', meditationIds: ['m3', 'm1', 'missing'] },
  { id: 'c2', title: 'Going on', meditationIds: ['m2'] },
];

const fakeContent = {
  fail: false,
  async read<T>(value: T): Promise<T> {
    if (this.fail) throw new Error('catalog: offline and no cache');
    return value;
  },
};

const content: CatalogContent = {
  listMeditations: () => fakeContent.read(meditations),
  getMeditation: (id) => fakeContent.read(meditations.find((m) => m.id === id) ?? null),
  getChunksForMeditation: (id) =>
    fakeContent.read(chunks.filter((c) => c.meditationId === id).sort((a, b) => a.order - b.order)),
  listCourses: () => fakeContent.read(courses),
  getCourse: (id) => fakeContent.read(courses.find((c) => c.id === id) ?? null),
  listCourseSessions: () => fakeContent.read([]),
  getTalk: () => fakeContent.read(null),
};

jest.mock('../wiring', () => ({
  get content() {
    return content;
  },
}));

let latest: AsyncResult<unknown> = { status: 'loading' };

function Probe({ use }: { use: () => AsyncResult<unknown> }) {
  latest = use();
  return null;
}

async function resultOf<T>(use: () => AsyncResult<T>): Promise<AsyncResult<T>> {
  await render(<Probe use={use} />);
  await settle();
  return latest as AsyncResult<T>;
}

function dataOf<T>(result: AsyncResult<T>): T {
  if (result.status !== 'ready') throw new Error(`expected ready, got ${result.status}`);
  return result.data;
}

beforeEach(() => {
  fakeContent.fail = false;
  latest = { status: 'loading' };
});

describe('catalog hooks', () => {
  test('useCourses lists every course', async () => {
    expect(dataOf(await resultOf(useCourses)).map((c) => c.id)).toEqual(['c1', 'c2']);
  });

  test('useMeditations lists every meditation', async () => {
    expect(dataOf(await resultOf(useMeditations))).toHaveLength(4);
  });

  test('useSingleMeditations excludes course members', async () => {
    expect(dataOf(await resultOf(useSingleMeditations)).map((m) => m.id)).toEqual(['solo']);
  });

  test('useCourseDetail returns lessons in course order', async () => {
    const detail = dataOf(await resultOf(() => useCourseDetail('c1')));
    expect(detail.course.id).toBe('c1');
    // The missing id is skipped: a gap in the catalog, not a crash.
    expect(detail.lessons.map((m) => m.id)).toEqual(['m3', 'm1']);
  });

  test('useCourseDetail fails for an unknown course', async () => {
    const result = await resultOf(() => useCourseDetail('nope'));
    expect(result.status).toBe('error');
  });

  test('useMeditationDetail returns the meditation and its chunks in order', async () => {
    const detail = dataOf(await resultOf(() => useMeditationDetail('m2')));
    expect(detail.meditation.id).toBe('m2');
    expect(detail.chunks.map((c) => c.id)).toEqual(['m2-a', 'm2-b']);
  });

  test('useMeditationDetail fails for an unknown meditation', async () => {
    const result = await resultOf(() => useMeditationDetail('nope'));
    expect(result.status).toBe('error');
  });

  test('a reader error gives status error, not a crash', async () => {
    fakeContent.fail = true;
    for (const use of [useCourses, useMeditations, useSingleMeditations, () => useCourseDetail('c1'), () => useMeditationDetail('m1')]) {
      const result = await resultOf<unknown>(use);
      expect(result.status).toBe('error');
      if (result.status === 'error') expect(result.error.message).toMatch(/offline/);
    }
  });
});
