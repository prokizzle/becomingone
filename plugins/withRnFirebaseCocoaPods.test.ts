import path from 'node:path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { setPodfileDisableSPM } = require('./withRnFirebaseCocoaPods');

// The RNFB package's `exports` map hides its plugin internals, so load the reference
// implementation by file path to prove this plugin writes the exact same Podfile block.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const rnfbPodfile = require(
  path.join(path.dirname(require.resolve('@react-native-firebase/app/package.json')), 'plugin/build/ios/podfile.js'),
);

const TEMPLATE = [
  "require File.join(File.dirname(`node --print \"require.resolve('react-native/package.json')\"`), \"scripts/react_native_pods\")",
  '',
  'prepare_react_native_project!',
  '',
  "target 'App' do",
  '  use_expo_modules!',
  'end',
  '',
].join('\n');

describe('setPodfileDisableSPM', () => {
  it('sets $RNFirebaseDisableSPM after prepare_react_native_project!, before the target block', () => {
    const out = setPodfileDisableSPM(TEMPLATE);
    const flag = out.indexOf('$RNFirebaseDisableSPM = true');
    expect(flag).toBeGreaterThan(out.indexOf('prepare_react_native_project!'));
    expect(flag).toBeLessThan(out.indexOf("target 'App'"));
  });

  it('writes the same block as the @react-native-firebase/app disableSPM option', () => {
    expect(setPodfileDisableSPM(TEMPLATE)).toBe(rnfbPodfile.setAppPodfileDisableSPM(TEMPLATE, true));
  });

  it('is idempotent across repeated prebuilds', () => {
    const once = setPodfileDisableSPM(TEMPLATE);
    expect(setPodfileDisableSPM(once)).toBe(once);
  });

  it('throws when the Podfile has no prepare_react_native_project! anchor', () => {
    expect(() => setPodfileDisableSPM("target 'App' do\nend\n")).toThrow();
  });
});
