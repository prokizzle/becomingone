import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  shanksDirFrom,
  autolinkingSearchPathsIssue,
  foreignNativeModulePaths,
  liveCheckRequirementIssue,
  remediationLines,
  sharedDepMismatches,
} from './check-meditation-shared-deps.mjs';

const BO_DIR = '/repo/apps/becomingone';
const SH_DIR = '/repo/apps/shanks-awareness';
const SDK = new Set(['expo-router', 'react-native-screens']);

const check = (bo, sh) =>
  sharedDepMismatches({ dependencies: bo }, { dependencies: sh }, BO_DIR, SH_DIR, SDK);

test('passes when every shared runtime dependency is declared identically', () => {
  assert.deepEqual(check({ zustand: '^5.0.15', xstate: '^5.33.2' }, { zustand: '^5.0.15', xstate: '^5.33.2' }), []);
});

test('reports a shared dependency declared with a different range', () => {
  assert.deepEqual(
    check({ zustand: '^5.0.15' }, { zustand: '^4.0.0' }),
    [{ name: 'zustand', becomingone: '^5.0.15', shanks: '^4.0.0' }],
  );
});

test('reports a BecomingOne dependency missing from Shanks', () => {
  assert.deepEqual(
    check({ 'shared-only-in-becomingone': '^1.0.0' }, {}),
    [{ name: 'shared-only-in-becomingone', becomingone: '^1.0.0', shanks: null }],
  );
});

test('treats file: links to the same package as equal, whatever the relative path', () => {
  assert.deepEqual(
    check(
      { '@feelingmindful/meditation-audio': 'file:./packages/meditation-audio' },
      { '@feelingmindful/meditation-audio': 'file:../becomingone/packages/meditation-audio' },
    ),
    [],
  );
});

test('reports file: links that point at different packages', () => {
  assert.equal(
    check(
      { '@feelingmindful/meditation-audio': 'file:./packages/meditation-audio' },
      { '@feelingmindful/meditation-audio': 'file:./vendor/meditation-audio' },
    ).length,
    1,
  );
});

test('ignores SDK-owned packages, which expo install --check governs per app', () => {
  assert.deepEqual(
    check(
      { expo: '~56.0.11', 'expo-router': '~56.2.10', 'react-native': '0.85.3', 'react-native-screens': '4.25.2', '@expo/ui': '~56.0.17' },
      { expo: '~56.0.23', 'expo-router': '~56.2.21', 'react-native': '0.85.3', 'react-native-screens': '~4.26.0', '@expo/ui': '~56.0.26' },
    ),
    [],
  );
});

test('ignores Shanks-only dependencies', () => {
  assert.deepEqual(check({}, { 'only-shanks': '2.0.0' }), []);
});

test('accepts Shanks autolinking limited to its own node_modules', () => {
  assert.equal(autolinkingSearchPathsIssue({ expo: { autolinking: { searchPaths: ['./node_modules'] } } }), null);
});

test('flags Shanks autolinking without searchPaths, which lets BecomingOne modules win', () => {
  assert.match(autolinkingSearchPathsIssue({ expo: {} }), /searchPaths/);
  assert.match(autolinkingSearchPathsIssue({}), /searchPaths/);
});

test('flags searchPaths that reach outside Shanks', () => {
  assert.match(
    autolinkingSearchPathsIssue({ expo: { autolinking: { searchPaths: ['./node_modules', '../becomingone/node_modules'] } } }),
    /searchPaths/,
  );
});

test('reports native module paths from another app\'s node_modules', () => {
  const resolved = {
    modules: [
      { packageName: 'expo-keep-awake', pods: [{ podspecDir: `${BO_DIR}/node_modules/expo-keep-awake/ios` }] },
      { packageName: 'expo-crypto', pods: [{ podspecDir: `${SH_DIR}/node_modules/expo-crypto/ios` }] },
    ],
  };
  assert.deepEqual(foreignNativeModulePaths(resolved, SH_DIR), [`${BO_DIR}/node_modules/expo-keep-awake/ios`]);
});

test('allows file: packages and Shanks-owned native module paths', () => {
  const resolved = {
    dependencies: {
      '@feelingmindful/meditation-audio': { root: `${BO_DIR}/packages/meditation-audio` },
      'react-native-svg': { root: `${SH_DIR}/node_modules/react-native-svg` },
    },
  };
  assert.deepEqual(foreignNativeModulePaths(resolved, SH_DIR), []);
});

test('does not treat a sibling directory sharing the app prefix as Shanks-owned', () => {
  const resolved = { root: `${SH_DIR}-copy/node_modules/expo-modules-core` };
  assert.deepEqual(foreignNativeModulePaths(resolved, SH_DIR), [`${SH_DIR}-copy/node_modules/expo-modules-core`]);
});

test('a required live check passes only with both apps installed', () => {
  assert.equal(liveCheckRequirementIssue({ required: true, shanksInstalled: true, becomingoneInstalled: true }), null);
});

test('a required live check fails without BecomingOne installed, the topology of EAS build 55', () => {
  assert.match(
    liveCheckRequirementIssue({ required: true, shanksInstalled: true, becomingoneInstalled: false }),
    /BecomingOne/,
  );
});

test('a required live check fails without Shanks installed', () => {
  assert.match(
    liveCheckRequirementIssue({ required: true, shanksInstalled: false, becomingoneInstalled: true }),
    /Shanks Awareness/,
  );
});

test('an optional live check never fails on what is installed', () => {
  assert.equal(liveCheckRequirementIssue({ required: false, shanksInstalled: false, becomingoneInstalled: false }), null);
});

test('leaves out the Firebase packages Shanks resolves to stubs (GOO-1014), and fails if Shanks declares one', () => {
  assert.deepEqual(check({ '@react-native-firebase/app': '^26.4.0', zustand: '^5.0.15' }, { zustand: '^5.0.15' }), []);
  assert.deepEqual(
    check({ '@react-native-firebase/auth': '^26.4.0' }, { '@react-native-firebase/auth': '^26.4.0' }),
    [{ name: '@react-native-firebase/auth', becomingone: '^26.4.0', shanks: '^26.4.0', stubbed: true }],
  );
  assert.deepEqual(
    sharedDepMismatches({ dependencies: {} }, { dependencies: {}, devDependencies: { '@react-native-firebase/app': '^26.4.0' } }, BO_DIR, SH_DIR, SDK),
    [{ name: '@react-native-firebase/app', becomingone: null, shanks: '^26.4.0', stubbed: true }],
  );
});

test('remediation names the fix each kind of mismatch needs (review of #1220)', () => {
  const shared = { name: 'zustand', becomingone: '^5.0.15', shanks: '^5.0.14' };
  const stubbed = { name: '@react-native-firebase/app', becomingone: null, shanks: '^26.4.0', stubbed: true };
  const sameRange = "Declare the same range in both apps' package.json and reinstall both.";
  const remove = "Remove each stubbed package from Shanks Awareness' package.json and reinstall Shanks.";
  assert.deepEqual(remediationLines([shared]), [sameRange]);
  assert.deepEqual(remediationLines([stubbed]), [remove]);
  assert.deepEqual(remediationLines([shared, stubbed]), [sameRange, remove]);
  assert.deepEqual(remediationLines([]), []);
});

test('the Shanks checkout comes from --shanks, else SHANKS_AWARENESS_DIR, else there is none', () => {
  assert.equal(shanksDirFrom(['node', 'x', '--shanks', '/sat'], { SHANKS_AWARENESS_DIR: '/env' }), '/sat');
  assert.equal(shanksDirFrom(['node', 'x'], { SHANKS_AWARENESS_DIR: '/env' }), '/env');
  assert.equal(shanksDirFrom(['node', 'x', '--require-live'], {}), null);
});
