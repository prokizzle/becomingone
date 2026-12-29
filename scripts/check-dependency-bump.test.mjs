// Offline: no test reaches npm or git.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  attributablePackages,
  changedDependencies,
  classifyMisaligned,
  headExpoVersion,
  nativeCandidates,
  otaReport,
  sdkMajorBump,
  selectBaseline,
} from './check-dependency-bump.mjs';

// Two SDKs' pins, trimmed to the packages these tests touch.
const SDK57 = { 'expo-audio': '~57.0.5', 'react-native': '0.86.3', 'react-native-reanimated': '4.5.1' };
const SDK58 = { 'expo-audio': '~58.0.10', 'react-native': '0.88.0', 'react-native-reanimated': '4.7.1' };

const pkg = (expo, extra = {}) => ({ dependencies: { expo, ...extra } });

test('an expo major change is a bump, read from the two package.json ranges', () => {
  assert.deepEqual(sdkMajorBump(pkg('~57.0.24'), pkg('~58.0.20')), { from: 57, to: 58 });
});

test('a patch or minor inside the same expo major is not a bump', () => {
  assert.equal(sdkMajorBump(pkg('~57.0.24'), pkg('~57.0.26')), null);
  assert.equal(sdkMajorBump(pkg('~58.0.20'), pkg('^58.1.0')), null);
});

test('a missing or unparseable expo range is not a bump, so the base baseline stays', () => {
  assert.equal(sdkMajorBump({}, pkg('~58.0.20')), null);
  assert.equal(sdkMajorBump(pkg('~57.0.24'), {}), null);
  assert.equal(sdkMajorBump(pkg('github:expo/expo'), pkg('~58.0.20')), null);
});

test('the head SDK version is the locked one when it satisfies the declared range', () => {
  const lock = { packages: { 'node_modules/expo': { version: '58.0.21' } } };
  assert.equal(headExpoVersion(pkg('~58.0.20'), lock), '58.0.21');
});

test('the head SDK version falls back to the range floor when the lock disagrees or is absent', () => {
  const stale = { packages: { 'node_modules/expo': { version: '57.0.26' } } };
  assert.equal(headExpoVersion(pkg('~58.0.20'), stale), '58.0.20');
  assert.equal(headExpoVersion(pkg('~58.0.20'), {}), '58.0.20');
});

test('same major: the base tree baseline is used and the head reader is never called', () => {
  const chosen = selectBaseline({
    bump: null,
    readBase: () => SDK57,
    readHead: () => assert.fail('head baseline read without a major bump'),
  });
  assert.deepEqual(chosen, { baseline: SDK57, source: 'base' });
});

test('major bump: the head SDK baseline is used, and an unreadable one fails closed', () => {
  const bump = { from: 57, to: 58 };
  assert.deepEqual(selectBaseline({ bump, readBase: () => SDK57, readHead: () => SDK58 }), {
    baseline: SDK58,
    source: 'head',
  });
  const failing = () => {
    throw new Error('npm pack failed');
  };
  assert.throws(() => selectBaseline({ bump, readBase: () => SDK57, readHead: failing }), /SDK 58.*npm pack failed/s);
});

test('changedDependencies covers dependencies, devDependencies and overrides, not removals', () => {
  const base = { dependencies: { a: '1.0.0', gone: '1.0.0' }, devDependencies: { d: '1.0.0' }, overrides: { x: '1.0.0' } };
  const head = {
    dependencies: { a: '1.0.1', added: '2.0.0' },
    devDependencies: { d: '1.0.0' },
    overrides: { x: '1.1.0', y: { z: '3.0.0' } },
  };
  assert.deepEqual(changedDependencies(base, head), [
    { name: 'a', from: '1.0.0', to: '1.0.1' },
    { name: 'added', from: undefined, to: '2.0.0' },
    { name: 'overrides>x', from: '1.0.0', to: '1.1.0' },
    { name: 'overrides>y>z', from: undefined, to: '3.0.0' },
  ]);
});

test('same major: a pin moved off the base SDK is introduced and fails', () => {
  const head = { expo: '~57.0.24', 'expo-audio': '~58.0.10' };
  const { introduced, inherited } = classifyMisaligned(head, new Set(['expo-audio']), SDK57);
  assert.deepEqual(introduced.map((m) => m.pkg), ['expo-audio']);
  assert.equal(inherited.length, 0);
});

test('a patch inside the SDK range is aligned, drift already on the base is only inherited', () => {
  const head = { 'expo-audio': '~57.0.9', 'react-native': '0.85.0' };
  const { introduced, inherited } = classifyMisaligned(head, new Set(['expo-audio']), SDK57);
  assert.equal(introduced.length, 0);
  assert.deepEqual(inherited.map((m) => m.pkg), ['react-native']);
});

test('an override that pins an Expo package off the SDK is introduced, under the package name', () => {
  const head = { 'react-native': '0.86.3', 'overrides>react-native': '0.87.0' };
  const { introduced } = classifyMisaligned(head, new Set(['react-native']), SDK57);
  assert.deepEqual(introduced, [{ pkg: 'react-native', declared: '0.87.0', expected: '0.86.3', introduced: true }]);
});

test('unparseable ranges and packages Expo does not manage are not judged', () => {
  const head = { 'expo-audio': 'github:someone/expo-audio', typescript: '~9.0.0' };
  assert.equal(classifyMisaligned(head, new Set(Object.keys(head)), SDK57).introduced.length, 0);
});

test('major bump: pins aligned to the new SDK pass, and the same tree fails against the old one', () => {
  const head = { expo: '~58.0.20', 'expo-audio': '~58.0.10', 'react-native': '0.88.0', 'react-native-reanimated': '4.7.1' };
  const changed = new Set(Object.keys(head));
  assert.equal(classifyMisaligned(head, changed, SDK58).introduced.length, 0);
  assert.equal(classifyMisaligned(head, changed, SDK57).introduced.length, 3);
});

test('major bump: a pin left at the old SDK version fails, not filed as inherited drift', () => {
  const head = { expo: '~58.0.20', 'expo-audio': '~58.0.10', 'react-native-reanimated': '4.5.1' };
  const owned = attributablePackages(new Set(['expo', 'expo-audio']), head, { from: 57, to: 58 });
  const { introduced, inherited } = classifyMisaligned(head, owned, SDK58);
  assert.deepEqual(introduced.map((m) => m.pkg), ['react-native-reanimated']);
  assert.equal(inherited.length, 0);
});

test('same major: only the packages this PR changed are attributable', () => {
  const changed = new Set(['expo-audio']);
  assert.equal(attributablePackages(changed, { expo: '~57.0.24', 'expo-audio': '~57.0.6' }, null), changed);
});

test('native candidates are shipped packages that Expo pins or that carry native code', () => {
  const head = { dependencies: { 'expo-audio': '~57.0.6', 'native-lib': '2.0.0', 'js-lib': '1.0.0', newcomer: '1.0.0' } };
  const looksNative = (name) => ({ 'native-lib': true, 'js-lib': false, newcomer: null })[name];
  const changed = new Set(['expo-audio', 'native-lib', 'js-lib', 'newcomer', 'jest-expo']);
  // jest-expo is a devDependency: never bundled, so it cannot move the fingerprint.
  assert.deepEqual(nativeCandidates(changed, head, { ...SDK57, 'jest-expo': '~57.0.1' }, looksNative), [
    'expo-audio',
    'native-lib',
    'newcomer',
  ]);
});

test('a native package change warns that OTA may be severed', () => {
  const report = otaReport({ scriptsChanged: false, nativeCandidates: ['expo', 'react-native'], changedCount: 2 });
  assert.match(report, /OTA SEVERANCE, possible/);
  assert.match(report, /expo, react-native/);
  assert.match(report, /fingerprint:generate/);
});

test('a scripts change makes the OTA severance certain', () => {
  assert.match(otaReport({ scriptsChanged: true, nativeCandidates: [], changedCount: 1 }), /OTA SEVERANCE, certain/);
});

test('JS-only changes report no OTA impact, and no changes report nothing', () => {
  assert.match(otaReport({ scriptsChanged: false, nativeCandidates: [], changedCount: 1 }), /No OTA impact expected/);
  assert.equal(otaReport({ scriptsChanged: false, nativeCandidates: [], changedCount: 0 }), '');
});
