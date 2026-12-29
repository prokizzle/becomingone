import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const initScript = join(here, 'init.mjs');
const TOKENS = ['Hello App Display Name', 'HelloWorld', 'helloworld', 'com.example.helloworld'];
const TARGETS = ['app.json', 'meditation.config.js'];

function run(root, ...args) {
  return execFileSync('node', [initScript, ...args], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
}

describe('init', () => {
  let root;
  before(() => {
    root = mkdtempSync(join(tmpdir(), 'init-test-'));
    for (const f of TARGETS) cpSync(join(repo, f), join(root, f));
    writeFileSync(join(root, '.create-expo.json'), '{}');
    writeFileSync(join(root, 'gitignore'), 'node_modules/\n');
    mkdirSync(join(root, '.docs', 'plans'), { recursive: true });
    writeFileSync(join(root, '.docs', 'plans', 'plan.md'), '# internal plan\n');
  });
  after(() => rmSync(root, { recursive: true, force: true }));

  it('replaces every placeholder and sets the ids', () => {
    run(root, '--name', 'My App', '--id', 'com.me.myapp');
    for (const f of TARGETS) {
      const text = readFileSync(join(root, f), 'utf8');
      for (const t of TOKENS) assert.ok(!text.includes(t), `${f} still has ${t}`);
    }
    const config = readFileSync(join(root, 'meditation.config.js'), 'utf8');
    assert.match(config, /ios: 'com\.me\.myapp'/);
    assert.match(config, /android: 'com\.me\.myapp'/);
    assert.match(config, /const name = 'My App'/);
    assert.match(config, /storageNamespace: 'myapp'/);
    assert.equal(JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo.name, 'My App');
  });

  it('deletes .create-expo.json and gitignore', () => {
    assert.ok(!existsSync(join(root, '.create-expo.json')));
    assert.ok(!existsSync(join(root, 'gitignore')));
  });

  it('deletes the internal .docs folder, which GitHub copies into template repos', () => {
    assert.ok(!existsSync(join(root, '.docs')));
  });

  it('changes nothing on a second run', () => {
    const before = TARGETS.map((f) => readFileSync(join(root, f), 'utf8'));
    run(root, '--name', 'My App', '--id', 'com.me.myapp');
    const after = TARGETS.map((f) => readFileSync(join(root, f), 'utf8'));
    assert.deepEqual(after, before);
  });

  it('rejects a missing name or an invalid id', () => {
    assert.throws(() => run(root, '--id', 'com.me.myapp'), /--name/);
    assert.throws(() => run(root, '--name', 'X', '--id', 'nodots'), /--id/);
  });
});

describe('packaging', () => {
  it('keeps gitignore identical to .gitignore', () => {
    assert.equal(readFileSync(join(repo, 'gitignore'), 'utf8'), readFileSync(join(repo, '.gitignore'), 'utf8'));
  });

  it('lists the renamePatterns create-expo-app needs', () => {
    const cfg = JSON.parse(readFileSync(join(repo, '.create-expo.json'), 'utf8'));
    assert.deepEqual(cfg.renamePatterns, ['!**/node_modules', 'app.json', 'meditation.config.js']);
  });
});
