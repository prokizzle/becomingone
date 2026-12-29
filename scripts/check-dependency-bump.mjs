#!/usr/bin/env node
/**
 * Gate for pull requests that change dependencies, Dependabot's or anyone's. Two risks:
 *
 * 1. SDK MISALIGNMENT. Expo pins the versions of its own packages that an SDK is tested against
 *    (expo/bundledNativeModules.json). A version the SDK does not expect can break the native
 *    build, or build fine and misbehave at runtime. This fails the gate.
 *
 * 2. OTA SEVERANCE. Once meditation.config.js names an EAS project, app.config.ts sets
 *    `runtimeVersion.policy: fingerprint`. When the fingerprint moves, every build already
 *    shipped stops receiving OTA updates until a new native build ships. This is reported, not
 *    failed: it is a consequence to plan for, not a defect.
 *
 *    What moves it: package.json contributes to the fingerprint only through its `scripts` field,
 *    so a scripts change severs OTA for certain. Dependency versions move it only when the set
 *    of autolinked native modules changes, which cannot be known without installing the pull
 *    request's tree, so a native package change is reported as possible.
 *
 * The baseline is read from disk, not from `expo install --check`, which inspects the installed
 * tree. CI installs the BASE branch's lockfile (always resolvable) to get
 * node_modules/expo/bundledNativeModules.json and compares the pull request's DECLARED ranges
 * against it, so a pull request whose dependency set npm cannot resolve still gets a readable
 * report before `npm ci --dry-run` fails. A range is aligned when its lowest satisfying version is
 * inside the range the SDK pins: a patch inside the SDK's own `~` range passes, a major does not.
 *
 * An SDK upgrade is judged against the SDK it moves to. When the `expo` range in package.json
 * changes major, the baseline is the new SDK's bundledNativeModules.json, read from the published
 * `expo` tarball (`npm pack`, needs the registry), and the upgrade answers for every pin.
 *
 * Not in package.json "scripts" on purpose: that block is a fingerprint input. CI runs it directly.
 *
 * Usage:  node scripts/check-dependency-bump.mjs <base-ref>
 * Exit 1: this pull request moves a package off the SDK baseline. Exit 2: no baseline to judge by.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import semver from 'semver';

const OVERRIDE_PREFIX = 'overrides>';

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * npm `overrides` pin versions too. The block is recursive and only its leaves are versions, so it
 * is flattened to path keys (`overrides>foo>bar`) rather than mixed into the dependency names,
 * where an override for a direct dependency would hide that dependency's own bump.
 */
function flattenOverrides(node, path, out) {
  for (const [key, value] of Object.entries(node ?? {})) {
    if (typeof value === 'string') out[[...path, key].join('>')] = value;
    else if (value && typeof value === 'object') flattenOverrides(value, [...path, key], out);
  }
  return out;
}

/** The package a flattened override pins. npm's `.` key means the package the block is keyed on. */
function overrideTarget(pathKey) {
  const segments = pathKey.split('>').slice(1);
  const leaf = segments.at(-1);
  return leaf === '.' ? segments.at(-2) : leaf;
}

const packageOf = (name) => (name.startsWith(OVERRIDE_PREFIX) ? overrideTarget(name) : name);

/** Every declared version in a package.json: dependencies, devDependencies and overrides. */
function declaredVersions(json) {
  return {
    ...(json?.dependencies ?? {}),
    ...(json?.devDependencies ?? {}),
    ...flattenOverrides(json?.overrides, ['overrides'], {}),
  };
}

/** Added or re-versioned entries between two package.json files. Removals cannot misalign. */
export function changedDependencies(basePackageJson, headPackageJson) {
  const base = declaredVersions(basePackageJson);
  const head = declaredVersions(headPackageJson);
  return Object.keys(head)
    .filter((name) => base[name] !== head[name])
    .map((name) => ({ name, from: base[name], to: head[name] }));
}

/** The SDK major a package.json declares through its `expo` range, or null if unreadable. */
function expoMajor(json) {
  const range = json?.dependencies?.expo;
  if (!range) return null;
  try {
    return semver.minVersion(range)?.major ?? null;
  } catch {
    return null;
  }
}

/** `{ from, to }` when the `expo` range moves to another major, else null. */
export function sdkMajorBump(basePackageJson, headPackageJson) {
  const from = expoMajor(basePackageJson);
  const to = expoMajor(headPackageJson);
  if (from === null || to === null || from === to) return null;
  return { from, to };
}

/** The `expo` version to read the head SDK's pins from: the locked one if it fits, else the floor. */
export function headExpoVersion(headPackageJson, headLock) {
  const range = headPackageJson.dependencies.expo;
  const locked = headLock?.packages?.['node_modules/expo']?.version;
  if (locked && semver.satisfies(locked, range)) return locked;
  return semver.minVersion(range).version;
}

/**
 * The pins to judge against: the base tree's, or on an SDK major bump the new SDK's. A head
 * baseline that cannot be read throws: the base one would fail every package of the upgrade, and
 * an empty one would pass every package.
 */
export function selectBaseline({ bump, readBase, readHead }) {
  if (!bump) return { baseline: readBase(), source: 'base' };
  try {
    return { baseline: readHead(), source: 'head' };
  } catch (error) {
    throw new Error(
      `could not read the SDK ${bump.to} baseline for the ${bump.from} -> ${bump.to} upgrade: ${error.message}`,
    );
  }
}

/** Unparseable ranges (git URLs, `file:` links) count as aligned: guessing would fail honest PRs. */
function isAligned(declared, expected) {
  let lowest;
  try {
    lowest = semver.minVersion(declared);
  } catch {
    return true;
  }
  if (!lowest) return true;
  return semver.satisfies(lowest, expected, { includePrerelease: true });
}

/**
 * The packages this pull request answers for: the ones it changed, since drift already on the
 * base branch is not its doing. An SDK upgrade answers for every pin, because a package left at
 * the old SDK's version is unchanged in the diff yet off the new SDK.
 */
export function attributablePackages(changedPackages, head, bump) {
  if (!bump) return changedPackages;
  return new Set(Object.keys(head).map(packageOf));
}

/**
 * Misaligned packages, keyed by package name. `introduced` fails the gate; `inherited` is drift
 * already on the base branch and is only reported. When a direct dependency and an override both
 * name a package, the override is reported: it is what npm enforces.
 */
export function classifyMisaligned(head, attributable, baseline) {
  const byPackage = new Map();
  for (const [name, declared] of Object.entries(head)) {
    const pkg = packageOf(name);
    const expected = baseline[pkg];
    if (!expected || isAligned(declared, expected)) continue;
    if (byPackage.has(pkg) && !name.startsWith(OVERRIDE_PREFIX)) continue;
    byPackage.set(pkg, { pkg, declared, expected, introduced: attributable.has(pkg) });
  }
  const misaligned = [...byPackage.values()];
  return { introduced: misaligned.filter((m) => m.introduced), inherited: misaligned.filter((m) => !m.introduced) };
}

/**
 * Whether a package in the base tree carries native code: `ios/`, `android/`, an Expo module
 * config or a codegen config. null when it is not installed there (a new package), so undecidable.
 */
function looksNativeOnDisk(pkg) {
  const dir = `node_modules/${pkg}`;
  if (!existsSync(dir)) return null;
  if (existsSync(`${dir}/android`) || existsSync(`${dir}/ios`)) return true;
  if (existsSync(`${dir}/expo-module.config.json`)) return true;
  try {
    return Boolean(JSON.parse(readFileSync(`${dir}/package.json`, 'utf8')).codegenConfig);
  } catch {
    return false;
  }
}

/**
 * Changed packages that could change the autolinked native set: shipped (in `dependencies`; a
 * devDependency is never bundled) and either pinned by the SDK or native. A new package cannot be
 * inspected, so it counts: a missed native change is a broken OTA channel, a spurious line costs
 * one command to disprove.
 */
export function nativeCandidates(changedPackages, headPackageJson, baseline, looksNative = looksNativeOnDisk) {
  const shipped = new Set(Object.keys(headPackageJson.dependencies ?? {}));
  return [...changedPackages].filter((pkg) => shipped.has(pkg) && (baseline[pkg] || looksNative(pkg) !== false));
}

const RULE = '='.repeat(80);

const MEASURE_STEPS = `To settle it, check out this branch, install its dependencies, and measure both
platforms (their autolinked module sets differ):

  node node_modules/@expo/fingerprint/bin/cli.js fingerprint:generate --platform ios
  node node_modules/@expo/fingerprint/bin/cli.js fingerprint:generate --platform android

Use the project's own @expo/fingerprint, not \`npx @expo/fingerprint\`, which runs
the latest published version: a hash from another version is no comparison.
Compare each hash with the runtimeVersion of the build in each store
(\`eas build:list\`). Equal means OTA still reaches that platform.`;

/** Risk 2, reported in proportion to what can be known. Empty when nothing changed. */
export function otaReport({ scriptsChanged, nativeCandidates: native, changedCount }) {
  if (scriptsChanged) {
    const also =
      native.length > 0
        ? `\n\nAlso changed, worth testing on the build this forces: ${plural(native.length, 'shipped native package')}.\n  ${native.join(', ')}`
        : '';
    return `
${RULE}
OTA SEVERANCE, certain. Read before merging.
${RULE}
package.json "scripts" changed, and @expo/fingerprint hashes that field. With the
fingerprint runtimeVersion policy, merging this moves the runtime version: every
build already shipped stops receiving OTA updates until a new native build ships.
${RULE}${also}`;
  }
  if (native.length > 0) {
    return `
${RULE}
OTA SEVERANCE, possible. Verify before merging.
${RULE}
${plural(native.length, 'shipped package')} that may carry native code changed:
  ${native.join(', ')}

Dependency versions move the fingerprint only when the set of autolinked native
modules changes. If it moves, every build already shipped stops receiving OTA
updates until a new native build ships.

${MEASURE_STEPS}
${RULE}`;
  }
  if (changedCount > 0) {
    return '\nNo OTA impact expected: the changed packages are devDependencies, overrides or\nJS-only packages, none of which change the autolinked native module set.';
  }
  return '';
}

/** `git show REF:path` resolves from the repository root, so add this checkout's prefix. */
function packageJsonAtRef(ref) {
  let prefix = '';
  try {
    prefix = run('git', ['rev-parse', '--show-prefix']).trim();
  } catch {
    // Not in a git checkout: the read below fails and says so.
  }
  return JSON.parse(run('git', ['show', `${ref}:${prefix}package.json`]));
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {};
  }
}

/**
 * The base SDK's pins, from the base tree CI installed. A missing file is fatal: an empty
 * baseline would mark every bump aligned.
 */
function baseSdkBaseline() {
  const path = 'node_modules/expo/bundledNativeModules.json';
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(
      `could not read the SDK baseline at ${path} (${error.message}). Install the base branch's lockfile first.`,
    );
  }
}

/** The head SDK's pins, from the published expo tarball. Needs the registry. */
function packedSdkBaseline(version) {
  const dir = mkdtempSync(join(tmpdir(), 'expo-sdk-'));
  try {
    const tarball = run('npm', ['pack', `expo@${version}`, '--pack-destination', dir, '--silent']).trim();
    return JSON.parse(run('tar', ['-xzOf', join(dir, tarball), 'package/bundledNativeModules.json']));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function printMisaligned(entries, write) {
  for (const { pkg, declared, expected } of entries) write(`  ${pkg}: ${declared}, SDK expects ${expected}`);
}

function main(baseRef) {
  // Head is read from disk: the working tree is what npm installs.
  const headPackageJson = readJson('package.json');
  let basePackageJson;
  try {
    basePackageJson = packageJsonAtRef(baseRef);
  } catch (error) {
    console.error(`FAIL: cannot read package.json at ${baseRef}: ${error.message}`);
    process.exit(2);
  }

  const changed = changedDependencies(basePackageJson, headPackageJson);
  if (changed.length === 0) {
    console.log(`No dependency version changes against ${baseRef}. Nothing to check.`);
    return;
  }
  console.log(`Dependency changes vs ${baseRef} (${changed.length}):`);
  for (const { name, from, to } of changed) console.log(`  ${name}: ${from ?? '(added)'} -> ${to}`);

  const bump = sdkMajorBump(basePackageJson, headPackageJson);
  let baseline;
  try {
    ({ baseline } = selectBaseline({
      bump,
      readBase: baseSdkBaseline,
      readHead: () => packedSdkBaseline(headExpoVersion(headPackageJson, readJson('package-lock.json'))),
    }));
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exit(2);
  }
  const sdk = bump ? bump.to : (expoMajor(basePackageJson) ?? 'base');
  if (bump) console.log(`\nSDK upgrade, ${bump.from} -> ${bump.to}: judging against SDK ${bump.to}'s own pins.`);

  const changedPackages = new Set(changed.map(({ name }) => packageOf(name)));
  const head = declaredVersions(headPackageJson);
  const { introduced, inherited } = classifyMisaligned(head, attributablePackages(changedPackages, head, bump), baseline);

  if (inherited.length > 0) {
    console.log(`\nAlready off the SDK baseline on ${baseRef}, not this change's doing (not failing):`);
    printMisaligned(inherited, console.log);
  }

  const scriptsChanged = JSON.stringify(basePackageJson.scripts ?? {}) !== JSON.stringify(headPackageJson.scripts ?? {});
  const report = otaReport({
    scriptsChanged,
    nativeCandidates: nativeCandidates(changedPackages, headPackageJson, baseline),
    changedCount: changed.length,
  });
  if (report) console.log(report);

  if (introduced.length > 0) {
    const verb = bump ? 'this SDK upgrade leaves packages off' : 'this change moves packages off';
    console.error(`\nFAIL: ${verb} the SDK ${sdk} baseline:\n`);
    printMisaligned(introduced, console.error);
    console.error(
      '\nExpo pins the versions of its own packages that each SDK is tested against. Re-pin\n' +
        'with `npx expo install <package>` rather than taking the bump as offered.',
    );
    process.exit(1);
  }
  console.log(`\nOK: no package this change touches is off the SDK ${sdk} baseline.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const baseRef = process.argv[2];
  if (!baseRef) {
    console.error('usage: node scripts/check-dependency-bump.mjs <base-ref>');
    process.exit(2);
  }
  main(baseRef);
}
