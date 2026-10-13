/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * BecomingOne's iOS privacy manifest and sign-in config (BOI-42). Anonymous-only: no Sign in with
 * Apple entitlement and no Apple or Google sign-in plugin. It collects the anonymous user ID (linked,
 * to run the account) and Sentry's crash and performance data (not linked: no setUser, no default
 * PII). Practice data stays on the phone and is not collected.
 */
type Collected = { NSPrivacyCollectedDataType: string; NSPrivacyCollectedDataTypeLinked: boolean; NSPrivacyCollectedDataTypeTracking: boolean; NSPrivacyCollectedDataTypePurposes: string[] };
const app = JSON.parse(readFileSync(path.join(__dirname, '..', 'app.json'), 'utf8')) as {
  expo: {
    ios: {
      entitlements: Record<string, unknown>;
      privacyManifests: {
        NSPrivacyTracking: boolean;
        NSPrivacyTrackingDomains: string[];
        NSPrivacyAccessedAPITypes: { NSPrivacyAccessedAPIType: string; NSPrivacyAccessedAPITypeReasons: string[] }[];
        NSPrivacyCollectedDataTypes: Collected[];
      };
    };
    plugins: (string | [string, unknown])[];
    extra: Record<string, unknown>;
  };
};
const { ios, plugins, extra } = app.expo;
const names = plugins.map((p) => (typeof p === 'string' ? p : p[0]));

describe('BecomingOne privacy manifest (BOI-42)', () => {
  it('has no sign-in entitlement, plugin or client id', () => {
    expect(ios.entitlements).not.toHaveProperty('com.apple.developer.applesignin');
    expect(names).not.toContain('expo-apple-authentication');
    expect(names).not.toContain('@react-native-google-signin/google-signin');
    expect(extra).not.toHaveProperty('googleWebClientId');
  });

  it('declares no tracking, the linked anonymous user ID and unlinked Sentry diagnostics', () => {
    const manifest = ios.privacyManifests;
    expect(manifest.NSPrivacyTracking).toBe(false);
    expect(manifest.NSPrivacyTrackingDomains).toEqual([]);
    const row = (type: string, linked: boolean): Collected => ({
      NSPrivacyCollectedDataType: `NSPrivacyCollectedDataType${type}`,
      NSPrivacyCollectedDataTypeLinked: linked,
      NSPrivacyCollectedDataTypeTracking: false,
      NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
    });
    expect(manifest.NSPrivacyCollectedDataTypes).toEqual([row('UserID', true), row('CrashData', false), row('PerformanceData', false)]);
  });

  it('declares the required-reason APIs GoodParts and Shanks declare', () => {
    expect(ios.privacyManifests.NSPrivacyAccessedAPITypes).toEqual([
      { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
      { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
      { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
    ]);
  });
});
