/**
 * Guards the template's scope: no crash reporting, onboarding, reflection, dialogue or Parts
 * code is reachable from the app's routes or sources, and the tab bar has exactly three tabs.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '..');
const SOURCE_DIRS = ['app', 'src'];
const SOURCE_FILE = /\.(ts|tsx|js|jsx)$/;
const TEST_FILE = /\.(test|testutil)\.(ts|tsx)$/;

// Matches `from '…'`, `import '…'`, `require('…')`, `import('…')` and `jest.mock('…')`.
const SPECIFIER = /(?:from\s+|import\s*\(?\s*|require\s*\(\s*|mock\s*\(\s*)['"]([^'"]+)['"]/g;

const FORBIDDEN: ReadonlyArray<{ readonly label: string; readonly pattern: RegExp }> = [
  { label: '@sentry/react-native', pattern: /@sentry\/react-native/ },
  { label: 'src/observability', pattern: /(^|\/)observability(\/|$)/ },
  { label: 'onboarding', pattern: /onboarding/i },
  { label: 'reflection', pattern: /reflection/i },
  { label: 'dialogue', pattern: /dialogue/i },
  { label: 'Parts', pattern: /(^|\/)parts(\/|$)|(^|\/)Parts[A-Za-z]*$|partsRoles|partsData/ },
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function sourceFiles(): string[] {
  return SOURCE_DIRS.flatMap((dir) => walk(join(ROOT, dir)))
    .map((path) => relative(ROOT, path))
    .filter((path) => SOURCE_FILE.test(path) && !TEST_FILE.test(path))
    .sort();
}

function specifiers(source: string): string[] {
  return [...source.matchAll(SPECIFIER)].map((match) => match[1]);
}

function violations(): string[] {
  return sourceFiles().flatMap((file) => {
    const found = specifiers(readFileSync(join(ROOT, file), 'utf8'));
    return FORBIDDEN.flatMap(({ label, pattern }) =>
      found
        .filter((specifier) => pattern.test(specifier))
        .map((specifier) => `${file} imports ${specifier} (${label})`),
    );
  });
}

describe('stripped template scope', () => {
  it('finds source files to check', () => {
    expect(sourceFiles()).toContain('app/_layout.tsx');
  });

  it('imports no crash reporting, onboarding, reflection, dialogue or Parts module', () => {
    expect(violations()).toEqual([]);
  });

  it('declares exactly the index, library and history tabs', () => {
    const layout = readFileSync(join(ROOT, 'app/(tabs)/_layout.tsx'), 'utf8');
    const tabs = [...layout.matchAll(/<Tabs\.Screen[\s\S]*?name="([^"]+)"/g)].map((m) => m[1]);
    expect(tabs).toEqual(['index', 'library', 'history']);
  });
});
