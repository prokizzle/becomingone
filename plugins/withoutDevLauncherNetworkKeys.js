// Keeps the Expo dev launcher's local-network permission out of store builds.
//
// expo-dev-client is a dependency of every build, and prebuild applies its dev-launcher plugin on
// its own. That plugin adds NSLocalNetworkUsageDescription ("Expo Dev Launcher uses the local
// network...") and the `_expo._tcp` Bonjour service to Info.plist. It also adds an Xcode build
// phase meant to strip both from release builds, but a release build can still ship them, and
// App Review then asks what a meditation app wants with the local network.
//
// So this removes them at prebuild for every EAS profile that is not a development client.
// Development-client profiles, and a local prebuild with no EAS profile at all, keep them: that is
// where the dev launcher connects to a dev server. The dev-client profiles come from eas.json
// (`developmentClient: true`, following `extends`), so adding a profile needs no change here.
//
// What goes: the dev launcher's own description (matched by its text) and the `_expo._tcp`
// Bonjour service, the Expo dev server's discovery service, whoever added it. Every other Bonjour
// service, and a description the app writes itself, stays.
//
// app.config.ts lists this plugin last. Prebuild applies expo-dev-client after the app's plugins,
// and a later plugin's Info.plist mod runs first, so this mod sees the keys the dev launcher added.
//
// It is plain CommonJS so that prebuild can load it on any supported Node version, and because
// the fingerprint (preset `strict`) hashes a plugin file's contents only when the config names it
// by path. `expo/config-plugins` is required lazily: the pure functions need nothing from it.
const fs = require('node:fs');
const path = require('node:path');

const DEV_LAUNCHER_SERVICE = '_expo._tcp';
const DEV_LAUNCHER_DESCRIPTION_MARK = 'Expo Dev Launcher';

/**
 * Whether one eas.json build profile is a development client, following `extends`. The nearest
 * profile that sets `developmentClient` decides, as EAS merges them. A cycle counts as no.
 * @param {Record<string, {extends?: string, developmentClient?: boolean}>} profiles
 * @param {string} name
 * @returns {boolean}
 */
function isDevClient(profiles, name) {
  const seen = new Set();
  let current = name;
  while (current && !seen.has(current)) {
    seen.add(current);
    const profile = profiles[current];
    if (!profile || typeof profile !== 'object') return false;
    if (typeof profile.developmentClient === 'boolean') return profile.developmentClient;
    current = profile.extends;
  }
  return false;
}

/**
 * The names of the eas.json build profiles that build a development client.
 * @param {unknown} easJson the parsed eas.json
 * @returns {string[]}
 */
function devClientProfiles(easJson) {
  const profiles = easJson && typeof easJson === 'object' ? easJson.build : undefined;
  if (!profiles || typeof profiles !== 'object') return [];
  return Object.keys(profiles).filter((name) => isDevClient(profiles, name));
}

/**
 * Reads eas.json from the project root. No eas.json means no dev-client profiles; an eas.json
 * that does not parse stops the build, since guessing could ship the keys or strip a dev build.
 * @param {string} projectRoot
 * @returns {unknown}
 */
function readEasJson(projectRoot) {
  const file = path.join(projectRoot, 'eas.json');
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`withoutDevLauncherNetworkKeys: cannot parse ${file}: ${error.message}`);
  }
}

/**
 * Pure: the Info.plist with the dev launcher's network keys removed, unless `profile` is a
 * development client or no EAS profile is set.
 * @param {Record<string, unknown>} infoPlist
 * @param {string | undefined} profile the EAS build profile, from EAS_BUILD_PROFILE
 * @param {string[]} devProfiles
 * @returns {Record<string, unknown>}
 */
function stripDevLauncherNetworkKeys(infoPlist, profile, devProfiles) {
  if (!profile || devProfiles.includes(profile)) return infoPlist;
  const { NSLocalNetworkUsageDescription: description, NSBonjourServices: services, ...rest } = infoPlist;
  const out = { ...rest };
  const isDevLauncherText = typeof description === 'string' && description.includes(DEV_LAUNCHER_DESCRIPTION_MARK);
  if (description !== undefined && !isDevLauncherText) out.NSLocalNetworkUsageDescription = description;
  if (Array.isArray(services)) {
    const kept = services.filter(
      (service) => String(service).toLowerCase().replace(/\.$/, '') !== DEV_LAUNCHER_SERVICE,
    );
    if (kept.length > 0) out.NSBonjourServices = kept;
  } else if (services !== undefined) {
    out.NSBonjourServices = services;
  }
  return out;
}

function withoutDevLauncherNetworkKeys(config) {
  const { withInfoPlist } = require('expo/config-plugins');
  return withInfoPlist(config, (modConfig) => {
    const profile = process.env.EAS_BUILD_PROFILE;
    const devProfiles = profile ? devClientProfiles(readEasJson(modConfig.modRequest.projectRoot)) : [];
    return {
      ...modConfig,
      modResults: stripDevLauncherNetworkKeys(modConfig.modResults, profile, devProfiles),
    };
  });
}

module.exports = withoutDevLauncherNetworkKeys;
module.exports.devClientProfiles = devClientProfiles;
module.exports.stripDevLauncherNetworkKeys = stripDevLauncherNetworkKeys;
