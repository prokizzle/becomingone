#!/usr/bin/env node
/**
 * Shanks Awareness bundles BecomingOne source (metro watchFolders) but resolves it from its
 * own node_modules only (`disableHierarchicalLookup`). So a runtime dependency both apps
 * declare must be declared the same way in both. Otherwise Shanks' typecheck sees
 * BecomingOne's types while its binary ships an older runtime, and neither typecheck can
 * catch the gap (GOO-795).
 *
 * SDK-owned packages are skipped: `npx expo install --check` governs them per app, and the two
 * apps may sit on different SDK patch releases. `file:` links compare by the directory they
 * point at, not by the path spelling.
 *
 * Shanks Awareness lives in a separate, private repository. This one holds BecomingOne at its
 * root; point the check at a Shanks checkout with `--shanks <dir>` or SHANKS_AWARENESS_DIR. With
 * neither, or when that directory has no package.json, the check says so and exits 0: there is
 * nothing here to compare against.
 *
 * Usage (from this repository's root, after `npm ci --legacy-peer-deps` in either app):
 *   node scripts/shared/check-meditation-shared-deps.mjs [--shanks <dir>] [--require-live]
 *
 * The live autolinking check can only see a foreign native module when BecomingOne's
 * node_modules sits next to Shanks' install, as on a dev machine (the topology that broke EAS
 * build 55). `--require-live` fails unless both apps are installed, so CI cannot pass it by
 * construction; the Shanks CI leg installs both before running it.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SDK_OWNED_PATTERNS = [/^expo$/, /^expo-/, /^@expo\//, /^@react-native\//, /^react$/, /^react-dom$/, /^react-native$/];

/**
 * BecomingOne dependencies Shanks deliberately leaves out (GOO-1014, SAT-117). Shanks never runs
 * Firebase: it resolves each of these to a throwing stub in its src/firebaseAbsent
 * (metro.config.js, jest.config.js, tsconfig.json), so it links no Firebase pods.
 */
export const SHANKS_STUBBED = new Set([
  '@react-native-firebase/app',
  '@react-native-firebase/auth',
  '@react-native-firebase/firestore',
  '@react-native-firebase/functions',
  '@react-native-firebase/storage',
]);

function isSdkOwned(name, sdkNames) {
  return sdkNames.has(name) || SDK_OWNED_PATTERNS.some((pattern) => pattern.test(name));
}

function normalize(spec, appDir) {
  return spec.startsWith('file:') ? `file:${resolve(appDir, spec.slice('file:'.length))}` : spec;
}

/** BecomingOne runtime dependencies that Shanks must also declare, with matching ranges. */
export function sharedDepMismatches(boPkg, shPkg, boDir, shDir, sdkNames = new Set()) {
  const bo = boPkg.dependencies ?? {};
  const sh = shPkg.dependencies ?? {};
  const shared = Object.keys(bo)
    .filter((name) => !isSdkOwned(name, sdkNames) && !SHANKS_STUBBED.has(name))
    .sort()
    .filter((name) => !(name in sh) || normalize(bo[name], boDir) !== normalize(sh[name], shDir))
    .map((name) => ({ name, becomingone: bo[name], shanks: sh[name] ?? null }));
  // A stubbed package declared again would bring its native pods back.
  const stubbedDeclared = Object.keys({ ...sh, ...(shPkg.devDependencies ?? {}) })
    .filter((name) => SHANKS_STUBBED.has(name))
    .sort()
    .map((name) => ({ name, becomingone: bo[name] ?? null, shanks: sh[name] ?? shPkg.devDependencies[name], stubbed: true }));
  return [...shared, ...stubbedDeclared];
}

const OWN_SEARCH_PATHS = ['./node_modules'];

/** null when Shanks' autolinking searches only its own node_modules, else the problem. */
export function autolinkingSearchPathsIssue(shPkg) {
  const searchPaths = shPkg.expo?.autolinking?.searchPaths;
  if (JSON.stringify(searchPaths) === JSON.stringify(OWN_SEARCH_PATHS)) return null;
  return `package.json expo.autolinking.searchPaths must be ${JSON.stringify(OWN_SEARCH_PATHS)}, found ${JSON.stringify(searchPaths ?? null)}`;
}

function collectAbsolutePaths(value) {
  if (typeof value === 'string') return value.startsWith(sep) ? [value] : [];
  if (value && typeof value === 'object') return Object.values(value).flatMap(collectAbsolutePaths);
  return [];
}

/**
 * Paths in autolinking output that come from a node_modules other than the app's own. file:
 * packages (no node_modules segment) are the app's declared dependencies and pass.
 */
export function foreignNativeModulePaths(resolved, appDir) {
  const own = `${join(appDir, 'node_modules')}${sep}`;
  const paths = collectAbsolutePaths(resolved).filter(
    (path) => path.includes(`${sep}node_modules${sep}`) && !path.startsWith(own),
  );
  return [...new Set(paths)].sort();
}

/** Autolinking output for each platform, or null when Shanks is not installed. */
function resolvedNativeModules(shDir) {
  const cli = join(shDir, 'node_modules/expo-modules-autolinking/bin/expo-modules-autolinking.js');
  if (!existsSync(cli)) return null;
  const run = (args) =>
    JSON.parse(execFileSync(process.execPath, [cli, ...args, '--json'], { cwd: shDir, encoding: 'utf8' }));
  return [
    run(['resolve', '--platform', 'apple']),
    run(['resolve', '--platform', 'android']),
    run(['react-native-config', '--platform', 'ios']),
    run(['react-native-config', '--platform', 'android']),
  ];
}

/** null when the live check can run as required, else why it cannot. */
export function liveCheckRequirementIssue({ required, shanksInstalled, becomingoneInstalled }) {
  if (!required) return null;
  const missing = [
    ...(shanksInstalled ? [] : ['Shanks Awareness']),
    ...(becomingoneInstalled ? [] : ['BecomingOne']),
  ];
  if (missing.length === 0) return null;
  return `--require-live needs both apps installed; run \`npm ci --legacy-peer-deps\` in ${missing.join(' and ')}`;
}

function autolinkingProblems(shPkg, shDir) {
  const configIssue = autolinkingSearchPathsIssue(shPkg);
  const resolved = resolvedNativeModules(shDir);
  const foreign = resolved === null ? [] : foreignNativeModulePaths(resolved, shDir);
  return { configIssue, foreign, checkedLive: resolved !== null };
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/**
 * expo's own list of SDK-pinned modules, from whichever app has it installed. null when
 * neither does: without it, SDK-pinned packages whose names match no pattern would be
 * reported as mismatches, so the caller refuses to run rather than guess.
 */
function sdkModuleNames(appDirs) {
  for (const dir of appDirs) {
    const path = join(dir, 'node_modules/expo/bundledNativeModules.json');
    if (existsSync(path)) return new Set(Object.keys(readJson(path)));
  }
  return null;
}

/** The Shanks checkout to compare against: `--shanks <dir>`, else SHANKS_AWARENESS_DIR, else null. */
export function shanksDirFrom(argv, env) {
  const flag = argv.indexOf('--shanks');
  const dir = flag >= 0 ? argv[flag + 1] : env.SHANKS_AWARENESS_DIR;
  return dir ? resolve(dir) : null;
}

function main() {
  const boDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const shDir = shanksDirFrom(process.argv, process.env);
  if (!shDir || !existsSync(join(shDir, 'package.json'))) {
    console.log('No Shanks Awareness checkout given (--shanks <dir> or SHANKS_AWARENESS_DIR), or it has no');
    console.log('package.json; skipping the shared dependency check, which compares the two apps.');
    return;
  }
  const sdkNames = sdkModuleNames([shDir, boDir]);
  if (sdkNames === null) {
    console.error('expo is not installed in Shanks Awareness or BecomingOne, so SDK-owned');
    console.error('packages cannot be told apart. Run `npm ci --legacy-peer-deps` in either app first.');
    process.exitCode = 2;
    return;
  }
  const shPkg = readJson(join(shDir, 'package.json'));
  const mismatches = sharedDepMismatches(
    readJson(join(boDir, 'package.json')),
    shPkg,
    boDir,
    shDir,
    sdkNames,
  );
  const autolinking = autolinkingProblems(shPkg, shDir);
  const liveIssue = liveCheckRequirementIssue({
    required: process.argv.includes('--require-live'),
    shanksInstalled: autolinking.checkedLive,
    becomingoneInstalled: existsSync(join(boDir, 'node_modules')),
  });
  reportMismatches(mismatches);
  reportAutolinking(autolinking);
  if (liveIssue) console.error(`Shanks autolinking: ${liveIssue}.`);
  const failed = mismatches.length > 0 || autolinking.configIssue || autolinking.foreign.length > 0 || liveIssue;
  if (failed) process.exitCode = 1;
}

function reportMismatches(mismatches) {
  if (mismatches.length === 0) {
    console.log('Shanks and BecomingOne declare their shared runtime dependencies identically.');
    return;
  }
  console.error('Shanks and BecomingOne disagree on shared runtime dependencies (GOO-795):');
  for (const { name, becomingone, shanks, stubbed } of mismatches) {
    if (stubbed) console.error(`  ${name}: Shanks resolves it to a stub (GOO-1014) and must not declare it (${shanks})`);
    else console.error(`  ${name}: becomingone ${becomingone}, shanks-awareness ${shanks ?? 'missing'}`);
  }
  for (const line of remediationLines(mismatches)) console.error(line);
}

/** What to do about the mismatches: align a shared range, or drop a stubbed package from Shanks. */
export function remediationLines(mismatches) {
  const lines = [];
  if (mismatches.some((m) => !m.stubbed)) lines.push("Declare the same range in both apps' package.json and reinstall both.");
  if (mismatches.some((m) => m.stubbed)) {
    lines.push("Remove each stubbed package from Shanks Awareness' package.json and reinstall Shanks.");
  }
  return lines;
}

function reportAutolinking({ configIssue, foreign, checkedLive }) {
  if (configIssue) console.error(`Shanks autolinking: ${configIssue}.`);
  if (foreign.length > 0) {
    console.error('Shanks autolinks native code from another node_modules, which EAS never installs:');
    for (const path of foreign) console.error(`  ${path}`);
  }
  if (configIssue || foreign.length > 0) return;
  const scope = checkedLive ? 'and every autolinked native module resolves from it' : '(not installed, so not resolved)';
  console.log(`Shanks autolinking searches only its own node_modules ${scope}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
