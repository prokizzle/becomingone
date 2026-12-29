import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  EXCEPTIONS,
  NO_LICENSE,
  checkLockfiles,
  isAllowedExpression,
  licenseOf,
  lockfilePackages,
  report,
  trackedLockfiles,
} from './check-licenses.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lock = (packages) => JSON.stringify({ lockfileVersion: 3, packages });

describe('isAllowedExpression', () => {
  it('accepts a single allowed identifier and rejects copyleft', () => {
    assert.equal(isAllowedExpression('MIT'), true);
    assert.equal(isAllowedExpression('GPL-3.0-only'), false);
    assert.equal(isAllowedExpression('AGPL-3.0-only'), false);
  });

  it('needs one allowed side of an OR and every side of an AND', () => {
    assert.equal(isAllowedExpression('(BSD-3-Clause OR GPL-2.0)'), true);
    assert.equal(isAllowedExpression('MIT AND Apache-2.0'), true);
    assert.equal(isAllowedExpression('Apache-2.0 AND LGPL-3.0-or-later'), false);
  });

  it('respects parentheses', () => {
    assert.equal(isAllowedExpression('GPL-2.0 AND (MIT OR ISC)'), false);
    assert.equal(isAllowedExpression('(GPL-2.0 OR MIT) AND ISC'), true);
  });

  it('treats malformed expressions, WITH clauses and no license as not allowed', () => {
    for (const bad of ['(MIT', 'MIT OR', 'MIT OR OR ISC', 'OR MIT', 'MIT)', 'GPL-2.0 WITH Classpath-exception-2.0', NO_LICENSE]) {
      assert.equal(isAllowedExpression(bad), false, bad);
    }
  });
});

describe('licenseOf', () => {
  it('reads the string form, the legacy object form, and absence', () => {
    assert.equal(licenseOf({ license: ' MIT ' }), 'MIT');
    assert.equal(licenseOf({ license: { type: 'ISC' } }), 'ISC');
    assert.equal(licenseOf({}), NO_LICENSE);
    assert.equal(licenseOf({ license: '' }), NO_LICENSE);
  });
});

describe('lockfilePackages', () => {
  it('lists installed packages, nested ones by their own name, and skips the root and links', () => {
    const text = lock({
      '': { name: 'app' },
      'node_modules/a': { version: '1.0.0', license: 'MIT' },
      'node_modules/a/node_modules/@scope/b': { version: '2.0.0', license: 'ISC', dev: true },
      'node_modules/local': { link: true, resolved: 'packages/local' },
    });
    assert.deepEqual(lockfilePackages(text), [
      { name: 'a', version: '1.0.0', license: 'MIT', dev: false },
      { name: '@scope/b', version: '2.0.0', license: 'ISC', dev: true },
    ]);
  });

  it('refuses a v1 lockfile and one with no packages map', () => {
    assert.throws(() => lockfilePackages(JSON.stringify({ lockfileVersion: 1, dependencies: {} })), /lockfileVersion 1/);
    assert.throws(() => lockfilePackages(JSON.stringify({ lockfileVersion: 3 })), /no `packages` map/);
  });
});

describe('checkLockfiles', () => {
  const exceptions = [{ name: /^weak$/, license: 'MPL-2.0', lockfiles: ['package-lock.json'], reason: 'reviewed' }];

  it('reports a package outside the allowlist', () => {
    const text = lock({ 'node_modules/gpl': { version: '1.0.0', license: 'GPL-3.0-only' } });
    const { violations } = checkLockfiles([{ label: 'package-lock.json', text }], { exceptions: [] });
    assert.deepEqual(violations, [
      { lockfile: 'package-lock.json', name: 'gpl', version: '1.0.0', license: 'GPL-3.0-only', dev: false },
    ]);
  });

  it('lets a reviewed exception through only for its exact license and lockfile', () => {
    const text = lock({ 'node_modules/weak': { version: '1.0.0', license: 'MPL-2.0' } });
    assert.deepEqual(checkLockfiles([{ label: 'package-lock.json', text }], { exceptions }).violations, []);
    assert.equal(checkLockfiles([{ label: 'other/package-lock.json', text }], { exceptions }).violations.length, 1);
    const relicensed = lock({ 'node_modules/weak': { version: '2.0.0', license: 'GPL-3.0-only' } });
    assert.equal(checkLockfiles([{ label: 'package-lock.json', text: relicensed }], { exceptions }).violations.length, 1);
  });

  it('names exceptions that matched nothing', () => {
    const text = lock({ 'node_modules/a': { version: '1.0.0', license: 'MIT' } });
    assert.deepEqual(checkLockfiles([{ label: 'package-lock.json', text }], { exceptions }).unusedExceptions, exceptions);
  });

  it('refuses an exception with no lockfile scope', () => {
    const unscoped = [{ name: /x/, license: 'MPL-2.0', lockfiles: [] }];
    assert.throws(() => checkLockfiles([], { exceptions: unscoped }), /must list the lockfiles/);
  });

  it('labels a lockfile that does not parse', () => {
    assert.throws(() => checkLockfiles([{ label: 'bad/package-lock.json', text: '{' }]), /bad\/package-lock.json/);
  });
});

describe('report', () => {
  const lockfiles = [{ label: 'package-lock.json' }];

  it('passes with a summary line', () => {
    const out = report({ lockfiles, violations: [], unusedExceptions: [] });
    assert.equal(out.exitCode, 0);
    assert.match(out.stdout, /Licenses OK across 1 lockfiles: package-lock.json/);
  });

  it('fails with each violation on stderr', () => {
    const violations = [{ lockfile: 'package-lock.json', name: 'gpl', version: '1.0.0', license: 'GPL-3.0-only', dev: true }];
    const out = report({ lockfiles, violations, unusedExceptions: [] });
    assert.equal(out.exitCode, 1);
    assert.match(out.stderr, /gpl@1\.0\.0 — GPL-3\.0-only \(dev\)/);
  });

  it('keeps stdout pure JSON in --json mode', () => {
    const unusedExceptions = [{ name: /^weak$/, license: 'MPL-2.0' }];
    const out = report({ lockfiles, violations: [], unusedExceptions }, { json: true });
    assert.deepEqual(JSON.parse(out.stdout), { violations: [], unusedExceptions: [{ name: '/^weak$/', license: 'MPL-2.0' }] });
    assert.match(out.stderr, /matched nothing/);
  });
});

describe('this repository', () => {
  it('has every dependency allowed or excepted, and no stale exception', () => {
    const lockfiles = trackedLockfiles(ROOT);
    assert.deepEqual(lockfiles.map((l) => l.label), ['package-lock.json']);
    const { violations, unusedExceptions } = checkLockfiles(lockfiles);
    assert.deepEqual(violations, []);
    assert.deepEqual(unusedExceptions, []);
  });

  it('gives every exception a reason', () => {
    for (const exception of EXCEPTIONS) assert.ok(exception.reason.length > 20, String(exception.name));
  });
});
