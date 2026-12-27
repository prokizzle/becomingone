// The native license list must match the dependencies in an OTA bundle.
const { createHash } = require('node:crypto');
const { collectMobileNotices } = require('./scripts/shared/mobile-notices.mjs');
module.exports = {
  // SDK 58 defaults to `balanced`, which hashes native modules and config plugins by package name
  // and version. Ours are in-repo (file: packages at 0.1.0, local plugins), so a native edit would
  // keep the runtime and an OTA could reach a binary without it. `strict` is the preset these
  // apps ran on before SDK 58 (SAT-154, BecomingOne decision 022).
  preset: 'strict',
  extraSources: [
    {
      type: 'contents',
      id: 'bundled-license-notices',
      contents: createHash('sha256').update(JSON.stringify({
        notices: collectMobileNotices(__dirname),
        android: require('./scripts/shared/mobile-license-sources.json').androidLicenses,
      })).digest('hex'),
      reasons: ['License notices are embedded in the native binary'],
    },
    { type: 'file', filePath: 'scripts/shared/mobile-notices.gradle', reasons: ['Native archive notice collection'] },
    { type: 'file', filePath: 'plugins/withFirebaseAuthLicenses.js', reasons: ['Android license texts for Firebase Auth dependencies'] },
    { type: 'file', filePath: 'plugins/firebase-auth-licenses.json', reasons: ['Android license texts for Firebase Auth dependencies'] },
  ],
};
