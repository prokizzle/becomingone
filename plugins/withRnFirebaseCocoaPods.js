/**
 * withRnFirebaseCocoaPods
 *
 * Expo config plugin that makes react-native-firebase resolve Firebase through CocoaPods
 * instead of Swift Package Manager, by writing `$RNFirebaseDisableSPM = true` into the
 * generated Podfile.
 *
 * RNFB 26.1+ defaults to SPM on React Native 0.75+, and RNFB 26.x refuses `pod install`
 * when SPM is combined with `use_frameworks! :linkage => :static` (which
 * `expo-build-properties` `ios.useFrameworks: "static"` sets). BecomingOne gets the flag from
 * the `@react-native-firebase/app` plugin's documented `ios.disableSPM` option. Shanks
 * Awareness links the same RNFB pods (shared engine) but cannot use that plugin: it ships no
 * GoogleService-Info.plist, and the plugin throws without one and would add
 * `FirebaseApp.configure()`. This plugin writes only the Podfile flag, as the identical
 * generated block (same tag, anchor and offset), so the two apps resolve Firebase the same way.
 */
// Resolve from the invoking app so shared plugins work with independent installs.
const { withPodfile } = require(require.resolve('@expo/config-plugins', { paths: [process.cwd(), __dirname] }));
const { mergeContents } = require(require.resolve('@expo/config-plugins/build/utils/generateCode', {
  paths: [process.cwd(), __dirname],
}));

// Must match @react-native-firebase/app's plugin/build/ios/podfile.js.
const TAG = '@react-native-firebase/app-disableSPM';
const ANCHOR = /prepare_react_native_project!/;
const FLAG = '$RNFirebaseDisableSPM = true';

/** Pure transform over the Podfile text; idempotent, throws when the anchor is missing. */
function setPodfileDisableSPM(src) {
  return mergeContents({ src, newSrc: FLAG, tag: TAG, anchor: ANCHOR, offset: 1, comment: '#' }).contents;
}

module.exports = function withRnFirebaseCocoaPods(config) {
  return withPodfile(config, (cfg) => {
    cfg.modResults.contents = setPodfileDisableSPM(cfg.modResults.contents);
    return cfg;
  });
};
module.exports.setPodfileDisableSPM = setPodfileDisableSPM;
