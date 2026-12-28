import config from '../../meditation.config';
import type { CoverKind } from '../theme/tokens';

export type LessonStatus = 'done' | 'current' | 'lock';

export interface Lesson {
  id: string;
  title: string;
  duration: string;
  status: LessonStatus;
}

export interface CourseData {
  id: string;
  eyebrow: string;
  title: string;
  author: string;
  totalLessons: number;
  totalMinutes: number;
  description: string;
  coverKind: CoverKind;
  lessons: readonly Lesson[];
}

// Static Foundations data per design. Real lookup wires later via course id.
export const FOUNDATIONS: CourseData = {
  id: 'foundations',
  eyebrow: 'Course 1 · Foundations',
  title: 'Settle in.',
  author: 'Your guide',
  totalLessons: 7,
  totalMinutes: 62,
  description:
    'A gentle first course in sitting still — learning to notice the breath, the body and the mind, and to rest there with calm attention.',
  coverKind: config.defaultCover,
  lessons: [
    { id: 'settle-in', title: 'Settle In', duration: '7 min', status: 'done' },
    { id: 'body-breath', title: 'Body & Breath', duration: '9 min', status: 'done' },
    { id: 'noticing-thoughts', title: 'Noticing Thoughts', duration: '11 min', status: 'done' },
    { id: 'staying-with-it', title: 'Staying With It', duration: '14 min', status: 'current' },
    { id: 'witness-not-fix', title: 'Witness, Not Fix', duration: '12 min', status: 'lock' },
    { id: 'softening', title: 'Softening', duration: '11 min', status: 'lock' },
    { id: 'return', title: 'Return', duration: '7 min', status: 'lock' },
  ],
};
