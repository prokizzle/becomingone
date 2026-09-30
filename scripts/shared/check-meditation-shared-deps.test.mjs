import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sharedDepMismatches } from './check-meditation-shared-deps.mjs';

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
    check({ '@react-native-firebase/app': '^26.4.0' }, { '@react-native-firebase/app': '^24.0.0' }),
    [{ name: '@react-native-firebase/app', becomingone: '^26.4.0', shanks: '^24.0.0' }],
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
