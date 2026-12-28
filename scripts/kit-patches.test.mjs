// Guards the patch-package fix for the Android playback service in
// @prokizzle/expo-meditation-audio 0.1.0 (ForegroundServiceDidNotStartInTimeException
// when a short track ends, or a session pauses, before the service is promoted).
// Delete the patch, this test and the postinstall script once a kit release ships the fix.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const KIT = '@prokizzle/expo-meditation-audio';
const KIT_DIR = join(ROOT, 'node_modules', KIT);
const SRC = join(KIT_DIR, 'android/src/main/java/expo/modules/meditationaudio');

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

test('npm install applies the patches with patch-package', () => {
  const pkg = readJson(join(ROOT, 'package.json'));
  assert.equal(pkg.scripts.postinstall, 'patch-package');
  assert.ok(pkg.devDependencies['patch-package'], 'patch-package is a devDependency');
});

test('the patch targets the installed kit version', () => {
  const { version } = readJson(join(KIT_DIR, 'package.json'));
  const patch = join(ROOT, 'patches', `${KIT.replace('/', '+')}+${version}.patch`);
  assert.ok(existsSync(patch), `no patch for ${KIT}@${version}: re-check the kit fix, then drop or regenerate it`);
});

test('the installed playback service promotes itself on every engine start', () => {
  const service = readFileSync(join(SRC, 'PlaybackService.kt'), 'utf8');
  assert.match(service, /addSession\(session\)/);
  assert.match(service, /override fun onStartCommand\(/);
  assert.match(service, /startForeground\(PLACEHOLDER_NOTIFICATION_ID, placeholderNotification\(\)\)/);
  assert.match(service, /onUpdateNotification\(session, \/\* startInForegroundRequired = \*\/ true\)/);
});

test('the installed engine tags its start so Media3 self-starts are told apart', () => {
  const engine = readFileSync(join(SRC, 'MeditationPlaybackEngine.kt'), 'utf8');
  assert.match(engine, /setAction\(PlaybackService\.ACTION_ENGINE_START\)/);
});
