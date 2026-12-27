/**
 * withFirebaseAuthLicenses
 *
 * `@react-native-firebase/auth` pulls `com.google.android.play:integrity` (and through it
 * `play:core-common`) and `com.google.re2j:re2j` into the Android release. Their POMs name only
 * a license id, and their archives carry no text for it, so the shared notice check in
 * `scripts/mobile-notices.gradle` fails the release build ("Missing bundled license text").
 * This writes the captured texts (firebase-auth-licenses.json; each `url` records where the
 * text was taken from) into the AboutLibraries config that react-native-legal reads.
 *
 * BecomingOne-only on purpose: the shared `androidLicenses` captures are a GoodParts fingerprint
 * input, and GoodParts ships none of these libraries.
 *
 * Must be listed before `./scripts/shared/withMobileNotices.cjs` in app.json. That plugin empties
 * `android/config/licenses` in its own `withAndroidManifest` mod, and Expo runs mods of one type
 * in reverse registration order, so this writer runs after it.
 */
const { withAndroidManifest } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');
const licenses = require('./firebase-auth-licenses.json');

function writeFirebaseAuthLicenses(platformProjectRoot) {
  const dir = path.join(platformProjectRoot, 'config', 'licenses');
  fs.mkdirSync(dir, { recursive: true });
  for (const [id, license] of Object.entries(licenses)) {
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(license));
  }
}

module.exports = function withFirebaseAuthLicenses(config) {
  return withAndroidManifest(config, (mod) => {
    writeFirebaseAuthLicenses(mod.modRequest.platformProjectRoot);
    return mod;
  });
};
module.exports.writeFirebaseAuthLicenses = writeFirebaseAuthLicenses;
