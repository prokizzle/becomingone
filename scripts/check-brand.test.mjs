import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FORBIDDEN_TERMS, OLD_TEACHER, OLD_ASSISTANT, checkBrand } from './check-brand.mjs';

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

test('a clean tree passes', () =>
  withDir({ 'a.ts': 'export const createPlaybackManager = () => parts;\n', 'b.md': '# My meditation app\n' }, (dir) => {
    assert.deepEqual(checkBrand(dir), []);
  }));

test('a legacy bundle id is one hit with file and line', () =>
  withDir({ 'a.ts': 'const ok = 1;\nconst id = "com.feelingmindful.x";\n' }, (dir) => {
    const hits = checkBrand(dir);
    assert.equal(hits.length, 1);
    assert.equal(hits[0].file, 'a.ts');
    assert.equal(hits[0].line, 2);
  }));

test('every banned term is caught', () => {
  const samples = [
    'feelingmindful', 'FeelingMindful', 'becomingone', 'BecomingOne', 'Becoming One',
    'goodparts', 'GoodParts', OLD_ASSISTANT, OLD_TEACHER, OLD_TEACHER.toUpperCase(),
    'SAT-123', 'BOI-7', 'GOO-1132', 'bo-playback', 'com.feelingmindful.app',
    'Internal Family Systems', 'IFS', 'protector', 'exile', 'firefighter', 'Self-energy', 'parts work',
  ];
  for (const sample of samples) {
    withDir({ 'f.txt': `x ${sample} y\n` }, (dir) => {
      assert.ok(checkBrand(dir).length >= 1, `missed: ${sample}`);
    });
  }
  assert.ok(FORBIDDEN_TERMS.length > 0);
});

test('IFS terms match whole words only', () =>
  withDir(
    { 'f.ts': 'const protectorate = 1; const exiled = 2; const IFSX = 3; const parts = []; const notifs = 1;\n' },
    (dir) => assert.deepEqual(checkBrand(dir), []),
  ));

test('node_modules, build output, .git and the .docs history are skipped', () =>
  withDir(
    {
      'node_modules/x/a.js': 'becomingone',
      'dist/a.js': 'becomingone',
      '.git/x': 'becomingone',
      '.docs/plans/plan.md': 'becomingone',
    },
    (dir) => assert.deepEqual(checkBrand(dir), []),
  ));

test('docs outside .docs are scanned: they ship in every generated app', () =>
  withDir({ 'docs/superpowers/plan.md': 'becomingone\n' }, (dir) =>
    assert.deepEqual(
      checkBrand(dir).map((h) => h.file),
      ['docs/superpowers/plan.md'],
    ),
  ));

test('the CLI exits 1 with a hit and 0 when clean', async () => {
  const { spawnSync } = await import('node:child_process');
  const cli = join(import.meta.dirname, 'check-brand.mjs');
  withDir({ 'a.ts': 'becomingone\n' }, (dir) => {
    assert.equal(spawnSync(process.execPath, [cli, dir]).status, 1);
  });
  withDir({ 'a.ts': 'ok\n' }, (dir) => {
    assert.equal(spawnSync(process.execPath, [cli, dir]).status, 0);
  });
});
