/// <reference types="node" />
// The practice log stays on the phone: the session lifecycle records through the practice-log
// store, and the root layout registers the app's device log before it renders.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const SRC = path.join(__dirname, '..');
const read = (file: string) => readFileSync(path.join(SRC, file), 'utf8');

describe('practice log wiring', () => {
  it('records finished sessions through practiceLog/router', () => {
    expect(read('navigation/useSessionLifecycle.ts')).toMatch(/from '\.\.\/practiceLog\/router'/);
  });

  it('registers the device log before the root layout renders', () => {
    const layout = readFileSync(path.join(SRC, '..', 'app', '_layout.tsx'), 'utf8');
    const registration = layout.search(/^setPracticeLogStore\(appPracticeLog\);$/m);
    expect(registration).toBeGreaterThan(-1);
    expect(registration).toBeLessThan(layout.indexOf('function RootLayout'));
  });

  it('wraps the app in the played lessons provider', () => {
    const layout = readFileSync(path.join(SRC, '..', 'app', '_layout.tsx'), 'utf8');
    expect(layout).toMatch(/<PlayedLessonsProvider>/);
  });
});
