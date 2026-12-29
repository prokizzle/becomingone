// Builds the Expo config from meditation.config.js. Expo passes app.json's content in as
// `config`; it is spread first, so app.json can add keys but every key set here wins.
import type { ConfigContext, ExpoConfig } from 'expo/config';

import meditation from './meditation.config';

// iOS builds with CocoaPods, which @prokizzle/expo-meditation-player needs for the
// LNPopupController pod. CocoaPods is Expo SDK 58's default; there is no config key for it
// (the schema rejects `ios.useCocoaPods`, so expo-doctor fails if it is set).
type IosConfig = NonNullable<ExpoConfig['ios']>;

const REQUIRED_REASON_APIS = [
  { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
  { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
  { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
];

function iosConfig(incoming: ExpoConfig['ios']): IosConfig {
  return {
    ...incoming,
    bundleIdentifier: meditation.ids.ios,
    supportsTablet: false,
    config: { ...incoming?.config, usesNonExemptEncryption: false },
    ...(meditation.ids.appleTeamId ? { appleTeamId: meditation.ids.appleTeamId } : {}),
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyAccessedAPITypes: REQUIRED_REASON_APIS,
      NSPrivacyCollectedDataTypes: [],
    },
  };
}

function androidConfig(incoming: ExpoConfig['android']): ExpoConfig['android'] {
  const icons = meditation.icons.android;
  return {
    ...incoming,
    package: meditation.ids.android,
    adaptiveIcon: {
      foregroundImage: icons.foreground,
      ...(icons.monochrome ? { monochromeImage: icons.monochrome } : {}),
      ...(icons.background ? { backgroundImage: icons.background } : {}),
      backgroundColor: icons.backgroundColor ?? meditation.colors.bg,
    },
    predictiveBackGestureEnabled: false,
  };
}

function plugins(): ExpoConfig['plugins'] {
  return [
    'expo-router',
    [
      'expo-splash-screen',
      {
        image: meditation.splash.image,
        resizeMode: meditation.splash.resizeMode ?? 'contain',
        backgroundColor: meditation.splash.backgroundColor ?? meditation.colors.bg,
      },
    ],
    'expo-font',
    'expo-asset',
    'react-native-legal',
    [
      'expo-build-properties',
      {
        ios: { deploymentTarget: '17.0', newArchEnabled: true },
        android: { minSdkVersion: 26, newArchEnabled: true, enableMinifyInReleaseBuilds: false },
      },
    ],
    '@prokizzle/expo-meditation-audio',
    [
      '@prokizzle/meditation-health',
      {
        healthShareUsageDescription: meditation.health.shareUsage,
        healthUpdateUsageDescription: meditation.health.updateUsage,
      },
    ],
    // Last: strips the dev launcher's local-network keys from store builds (see the file).
    './plugins/withoutDevLauncherNetworkKeys',
  ];
}

function easConfig(extra: ExpoConfig['extra']): Partial<ExpoConfig> {
  const { projectId, owner } = meditation.eas ?? {};
  return {
    extra: { ...extra, router: {}, ...(projectId ? { eas: { projectId } } : {}) },
    ...(owner ? { owner } : {}),
    ...(projectId
      ? { runtimeVersion: { policy: 'fingerprint' as const }, updates: { url: `https://u.expo.dev/${projectId}` } }
      : {}),
  };
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const { web: _web, ...incoming } = config;
  return {
    ...incoming,
    name: meditation.app.name,
    slug: meditation.app.slug,
    version: meditation.app.version,
    scheme: meditation.app.scheme,
    orientation: 'portrait',
    userInterfaceStyle: meditation.app.userInterfaceStyle ?? 'light',
    icon: meditation.icons.app,
    ios: iosConfig(incoming.ios),
    android: androidConfig(incoming.android),
    plugins: plugins(),
    experiments: { ...incoming.experiments, typedRoutes: true },
    ...easConfig(incoming.extra),
  };
};
