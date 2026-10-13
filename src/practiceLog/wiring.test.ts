/// <reference types="node" />
// Every reader and writer of reflections and session history goes through the practice-log switch
// (SAT-135), so Shanks' device mode covers each path. A direct import of the Supabase functions
// would bypass it and send Shanks practice data to the server again.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const SRC = path.join(__dirname, '..');
const read = (file: string) => readFileSync(path.join(SRC, file), 'utf8');

const CALLERS = [
  'firebase/reflections.ts',
  'firebase/usePlayedLessonIds.ts',
  'firebase/useRecentReflections.ts',
  'firebase/useNextUnplayedMeditation.ts',
  'navigation/useSessionLifecycle.ts',
];

describe('practice-log callers use the switch (SAT-135)', () => {
  it.each(CALLERS)('%s imports its practice calls from practiceLog/router', (file) => {
    const source = read(file);
    expect(source).not.toMatch(/from '\.\.\/supabase\/reflections'/);
    expect(source).toMatch(/from '\.\.\/practiceLog\/router'/);
  });
});

// BOI-42: BecomingOne keeps practice data on the phone too, on either backend.
describe('practice data stays on the phone in BecomingOne (BOI-42)', () => {
  it.each(CALLERS)('%s writes nothing to Firestore', (file) => {
    expect(read(file)).not.toMatch(/collection\(getFirestore\(\), 'users'/);
  });

  it('registers its device log before the root layout renders', () => {
    const layout = readFileSync(path.join(SRC, '..', 'app', '_layout.tsx'), 'utf8');
    const registration = layout.search(/^setPracticeLogStore\(becomingOnePracticeLog\);$/m);
    expect(registration).toBeGreaterThan(-1);
    expect(registration).toBeLessThan(layout.indexOf('function RootLayout'));
  });
});
