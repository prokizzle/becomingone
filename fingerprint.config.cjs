module.exports = {
  // SDK 58 defaults to `balanced`, which hashes native modules and config plugins by package name
  // and version. `strict` also hashes their contents, so a native edit in a local module changes
  // the runtime version and an OTA update cannot reach a binary built without it.
  preset: 'strict',
};
