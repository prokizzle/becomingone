import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DENYLIST_ENV, DENYLIST_FILE, checkBrand, loadDenylist, parseDenylist } from './check-brand.mjs';

/** Neutral sample terms: a company name, a bundle id prefix, a case-sensitive tracker id, a whole word. */
const SAMPLE_DENYLIST = ['# sample', '', 'acmecorp', 'com\\.acmecorp\\.', '/(?<![A-Za-z0-9])ABC-\\d+/', '/\\bWidgetron\\b/'].join('\n');
const TERMS = parseDenylist(SAMPLE_DENYLIST);
const CLI = join(import.meta.dirname, 'check-brand.mjs');

function withDir(files, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'brand-'));
  try {
    for (const [name, body] of Object.entries(files)) {
      const full = join(dir, name);
      mkdirSync(join(full, '..'), { recursive: true });
      writeFileSync(full, body);
    }
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function runCli(dir, env = {}) {
  const clean = { ...process.env };
  delete clean[DENYLIST_ENV];
  return spawnSync(process.execPath, [CLI, dir], { env: { ...clean, ...env }, encoding: 'utf8' });
}

test('the parser skips blanks and comments and numbers entries by line', () => {
  assert.equal(TERMS.length, 4);
  assert.deepEqual(
    TERMS.map((t) => t.label),
    ['denylist entry 3', 'denylist entry 4', 'denylist entry 5', 'denylist entry 6'],
  );
});

test('plain entries are case-insensitive; /source/flags entries keep their own flags', () => {
  assert.ok(TERMS[0].pattern.test('AcmeCorp'));
  assert.ok(TERMS[2].pattern.test('ABC-123'));
  assert.ok(!TERMS[2].pattern.test('abc-123'));
});

test('an invalid regex throws with its line number', () => {
  assert.throws(() => parseDenylist('ok\n(unclosed'), /line 2/);
});

test('empty or missing text gives no terms', () => {
  assert.deepEqual(parseDenylist(''), []);
  assert.deepEqual(parseDenylist(null), []);
});

test('the loader prefers the environment, then the file, then null', () =>
  withDir({ [DENYLIST_FILE]: 'fromfile\n' }, (dir) => {
    assert.equal(loadDenylist(dir, { [DENYLIST_ENV]: 'fromenv' }), 'fromenv');
    assert.equal(loadDenylist(dir, {}), 'fromfile\n');
    assert.equal(loadDenylist(dir, { [DENYLIST_ENV]: '  ' }), 'fromfile\n');
    withDir({}, (empty) => assert.equal(loadDenylist(empty, {}), null));
  }));

test('a clean tree passes', () =>
  withDir({ 'a.ts': 'export const createPlaybackManager = () => parts;\n', 'b.md': '# My meditation app\n' }, (dir) => {
    assert.deepEqual(checkBrand(dir, TERMS), []);
  }));

test('a bundle id is one hit per term with file and line, and no matched text', () =>
  withDir({ 'a.ts': 'const ok = 1;\nconst id = "com.acmecorp.x";\n' }, (dir) => {
    const hits = checkBrand(dir, TERMS);
    assert.deepEqual(
      hits.map((h) => [h.file, h.line]),
      [
        ['a.ts', 2],
        ['a.ts', 2],
      ],
    );
    assert.ok(hits.every((h) => !('text' in h)));
  }));

test('every sample term is caught', () => {
  for (const sample of ['acmecorp', 'ACMECORP', 'com.acmecorp.app', 'ABC-123', 'Widgetron']) {
    withDir({ 'f.txt': `x ${sample} y\n` }, (dir) => {
      assert.ok(checkBrand(dir, TERMS).length >= 1, `missed: ${sample}`);
    });
  }
});

test('word-boundary entries match whole words only', () =>
  withDir({ 'f.ts': 'const Widgetrons = 1; const XABC-1 = 2;\n' }, (dir) => assert.deepEqual(checkBrand(dir, TERMS), [])));

test('no terms means no hits', () => withDir({ 'a.ts': 'acmecorp\n' }, (dir) => assert.deepEqual(checkBrand(dir, []), [])));

test('node_modules, build output, .git, the .docs history and the denylist file are skipped', () =>
  withDir(
    {
      'node_modules/x/a.js': 'acmecorp',
      'dist/a.js': 'acmecorp',
      '.git/x': 'acmecorp',
      '.docs/plans/plan.md': 'acmecorp',
      [DENYLIST_FILE]: 'acmecorp\n',
    },
    (dir) => assert.deepEqual(checkBrand(dir, TERMS), []),
  ));

test('docs outside .docs are scanned: they ship in every generated app', () =>
  withDir({ 'docs/superpowers/plan.md': 'acmecorp\n' }, (dir) =>
    assert.deepEqual(
      checkBrand(dir, TERMS).map((h) => h.file),
      ['docs/superpowers/plan.md'],
    ),
  ));

test('the CLI exits 1 with a hit, 0 when clean, and does not print the term', () => {
  withDir({ 'a.ts': 'acmecorp\n' }, (dir) => {
    const res = runCli(dir, { [DENYLIST_ENV]: 'acmecorp' });
    assert.equal(res.status, 1);
    assert.ok(!res.stderr.includes('acmecorp'));
  });
  withDir({ 'a.ts': 'ok\n' }, (dir) => assert.equal(runCli(dir, { [DENYLIST_ENV]: 'acmecorp' }).status, 0));
});

test('the CLI reads the local denylist file', () =>
  withDir({ 'a.ts': 'acmecorp\n', [DENYLIST_FILE]: 'acmecorp\n' }, (dir) => assert.equal(runCli(dir).status, 1)));

test('the CLI skips and passes with no denylist', () =>
  withDir({ 'a.ts': 'acmecorp\n' }, (dir) => {
    const res = runCli(dir);
    assert.equal(res.status, 0);
    assert.match(res.stdout, /skipped/);
  }));

test('the CLI exits 2 on an invalid denylist', () =>
  withDir({ 'a.ts': 'ok\n' }, (dir) => assert.equal(runCli(dir, { [DENYLIST_ENV]: '(bad' }).status, 2)));
