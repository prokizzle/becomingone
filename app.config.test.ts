import type { ExpoConfig } from 'expo/config';

import buildConfig from './app.config';
import meditationConfig from './meditation.config';

type PluginEntry = string | [string, unknown];

function build(incoming: Partial<ExpoConfig> = {}): ExpoConfig {
  return buildConfig({ config: incoming } as Parameters<typeof buildConfig>[0]);
}

function pluginNames(config: ExpoConfig): string[] {
  return ((config.plugins ?? []) as PluginEntry[]).map((p) => (typeof p === 'string' ? p : p[0]));
}

function pluginOptions(config: ExpoConfig, name: string): Record<string, unknown> | undefined {
  const entry = ((config.plugins ?? []) as PluginEntry[]).find(
    (p) => Array.isArray(p) && p[0] === name,
  ) as [string, Record<string, unknown>] | undefined;
  return entry?.[1];
}

describe('app.config.ts', () => {
  it('takes the bundle ids from meditation.config.js', () => {
    const config = build();
    expect(config.ios?.bundleIdentifier).toBe(meditationConfig.ids.ios);
    expect(config.android?.package).toBe(meditationConfig.ids.android);
  });

  it('takes the name, slug and scheme from meditation.config.js', () => {
    const config = build({ name: 'from app.json', slug: 'from-app-json' });
    expect(config.name).toBe(meditationConfig.app.name);
    expect(config.slug).toBe(meditationConfig.app.slug);
    expect(config.scheme).toBe(meditationConfig.app.scheme);
  });

  it('keeps keys from app.json that meditation.config.js does not set', () => {
    const config = build({ description: 'kept' });
    expect(config.description).toBe('kept');
  });

  // Expo SDK 58 prebuild uses CocoaPods by default and its config schema rejects
  // `ios.useCocoaPods`, so expo-doctor fails if either file sets it.
  it('leaves ios.useCocoaPods out of the config and app.json', () => {
    expect(build().ios).not.toHaveProperty('useCocoaPods');
    const appJson = require('./app.json') as { expo: { ios?: Record<string, unknown> } };
    expect(appJson.expo.ios ?? {}).not.toHaveProperty('useCocoaPods');
  });

  it('applies the kit, license and build-properties plugins', () => {
    const names = pluginNames(build());
    expect(names).toEqual(
      expect.arrayContaining([
        '@prokizzle/expo-meditation-audio',
        '@prokizzle/meditation-health',
        'react-native-legal',
        'expo-build-properties',
      ]),
    );
  });

  it('targets iOS 17.0 and Android API 26', () => {
    const options = pluginOptions(build(), 'expo-build-properties') as {
      ios: { deploymentTarget: string };
      android: { minSdkVersion: number };
    };
    expect(options.ios.deploymentTarget).toBe('17.0');
    expect(options.android.minSdkVersion).toBe(26);
  });

  it('writes the health usage strings with the app name', () => {
    const options = pluginOptions(build(), '@prokizzle/meditation-health') as {
      healthShareUsageDescription: string;
      healthUpdateUsageDescription: string;
    };
    expect(options.healthShareUsageDescription).toContain(meditationConfig.app.name);
    expect(options.healthUpdateUsageDescription).toContain(meditationConfig.app.name);
  });

  it('has no Firebase, Sentry or Supabase plugin', () => {
    for (const name of pluginNames(build())) {
      expect(name).not.toMatch(/firebase|sentry|supabase/i);
    }
  });

  it('has no web target and no Firebase service files', () => {
    const config = build();
    expect(config).not.toHaveProperty('web');
    expect(config.ios).not.toHaveProperty('googleServicesFile');
    expect(config.android).not.toHaveProperty('googleServicesFile');
  });

  it('declares no tracking and collects no data', () => {
    const manifest = build().ios?.privacyManifests;
    expect(manifest?.NSPrivacyTracking).toBe(false);
    expect(manifest?.NSPrivacyTrackingDomains).toEqual([]);
    expect(manifest?.NSPrivacyCollectedDataTypes).toEqual([]);
  });

  it('declares the required-reason APIs the app and its libraries use', () => {
    expect(build().ios?.privacyManifests?.NSPrivacyAccessedAPITypes).toEqual([
      { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
      { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
      { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
    ]);
  });

  it('has no sign-in entitlement or plugin', () => {
    const config = build();
    expect(config.ios?.entitlements ?? {}).not.toHaveProperty('com.apple.developer.applesignin');
    const names = pluginNames(config);
    expect(names).not.toContain('expo-apple-authentication');
    expect(names).not.toContain('@react-native-google-signin/google-signin');
  });

  it('sets no EAS project, owner or update URL until the config names a project', () => {
    const config = build();
    expect(config).not.toHaveProperty('owner');
    expect(config).not.toHaveProperty('updates');
    expect(config.extra ?? {}).not.toHaveProperty('eas');
  });
});

// The dev launcher (expo-dev-client) adds a local-network usage string and the `_expo._tcp`
// Bonjour service to Info.plist at prebuild. Store builds must not carry them, or App Review asks
// what the app wants with the local network. These tests run the Info.plist mods the way prebuild
// does: the app's plugins first, then expo-dev-client, which prebuild adds on its own.
describe('dev launcher network keys', () => {
  const PLUGIN = './plugins/withoutDevLauncherNetworkKeys';
  const DEV_LAUNCHER_TEXT =
    'Expo Dev Launcher uses the local network to discover and connect to development servers running on your computer.';

  type Plist = Record<string, unknown>;
  type ModConfig = ExpoConfig & { mods?: { ios?: { infoPlist?: (c: unknown) => Promise<{ modResults: Plist }> } } };

  async function prebuildInfoPlist(profile: string | undefined, start: Plist = {}): Promise<Plist> {
    const { withPlugins } = require('expo/config-plugins') as {
      withPlugins: (c: ModConfig, p: unknown[]) => ModConfig;
    };
    const saved = process.env.EAS_BUILD_PROFILE;
    if (profile === undefined) delete process.env.EAS_BUILD_PROFILE;
    else process.env.EAS_BUILD_PROFILE = profile;
    try {
      const base = { ...build(), _internal: { projectRoot: __dirname } } as ModConfig;
      const ours = ((base.plugins ?? []) as PluginEntry[]).filter((p) => p === PLUGIN);
      const withOurs = withPlugins(base, ours);
      const config = withPlugins(withOurs, ['expo-dev-client']);
      const result = await config.mods!.ios!.infoPlist!({
        ...config,
        modResults: JSON.parse(JSON.stringify(start)) as Plist,
        modRequest: { platform: 'ios', modName: 'infoPlist', projectRoot: __dirname, introspect: true },
      });
      return result.modResults;
    } finally {
      if (saved === undefined) delete process.env.EAS_BUILD_PROFILE;
      else process.env.EAS_BUILD_PROFILE = saved;
    }
  }

  it('lists the strip plugin last, after every plugin that could add the keys', () => {
    expect(pluginNames(build()).at(-1)).toBe(PLUGIN);
  });

  it.each(['production', 'preview'])('leaves both keys out of a %s build', async (profile) => {
    const plist = await prebuildInfoPlist(profile);
    expect(plist).not.toHaveProperty('NSLocalNetworkUsageDescription');
    expect(plist).not.toHaveProperty('NSBonjourServices');
  });

  it.each(['development', 'development-testflight'])('keeps both keys in a %s build', async (profile) => {
    const plist = await prebuildInfoPlist(profile);
    expect(plist.NSLocalNetworkUsageDescription).toBe(DEV_LAUNCHER_TEXT);
    expect(plist.NSBonjourServices).toEqual(['_expo._tcp']);
  });

  it('keeps both keys in a local prebuild with no EAS profile', async () => {
    const plist = await prebuildInfoPlist(undefined);
    expect(plist.NSBonjourServices).toEqual(['_expo._tcp']);
  });

  it('keeps Bonjour services and a usage string the app adds itself', async () => {
    const own = { NSLocalNetworkUsageDescription: 'Finds your speaker.', NSBonjourServices: ['_cast._tcp'] };
    expect(await prebuildInfoPlist('production', own)).toEqual(expect.objectContaining(own));
  });
});

describe('devClientProfiles', () => {
  const { devClientProfiles } = require('./plugins/withoutDevLauncherNetworkKeys') as {
    devClientProfiles: (eas: unknown) => string[];
  };

  it('reads the dev-client profiles from the real eas.json', () => {
    expect(devClientProfiles(require('./eas.json')).sort()).toEqual(['development', 'development-testflight']);
  });

  it('follows extends, and lets a profile turn developmentClient back off', () => {
    const eas = {
      build: {
        base: { developmentClient: true },
        child: { extends: 'base' },
        grandchild: { extends: 'child' },
        release: { extends: 'base', developmentClient: false },
        store: {},
      },
    };
    expect(devClientProfiles(eas).sort()).toEqual(['base', 'child', 'grandchild']);
  });

  it('stops at an extends cycle instead of looping', () => {
    expect(devClientProfiles({ build: { a: { extends: 'b' }, b: { extends: 'a' } } })).toEqual([]);
  });

  it('returns no profiles when eas.json has no build section', () => {
    expect(devClientProfiles({})).toEqual([]);
    expect(devClientProfiles(null)).toEqual([]);
  });
});
