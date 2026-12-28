/// <reference types="node" />
// The practice log stays on the phone: the session lifecycle records into the device log, and the
// root layout wraps the app in the played lessons provider.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const SRC = path.join(__dirname, '..');
const read = (file: string) => readFileSync(path.join(SRC, file), 'utf8');

describe('practice log wiring', () => {
  it('records finished sessions in the device log', () => {
    expect(read('navigation/useSessionLifecycle.ts')).toMatch(/from '\.\.\/practiceLog\/appLog'/);
  });

  it('wraps the app in the played lessons provider', () => {
    const layout = readFileSync(path.join(SRC, '..', 'app', '_layout.tsx'), 'utf8');
    expect(layout).toMatch(/<PlayedLessonsProvider>/);
  });
});
