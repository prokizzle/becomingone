#!/usr/bin/env node
/**
 * Fails when any npm dependency declares a license outside the allowlist.
 *
 * The app ships as a store binary, so every bundled dependency's license has to be one you have
 * reviewed and can meet in that binary. This reads every tracked package-lock.json and checks the
 * `license` npm recorded for each installed package. It needs no install, so it runs in
 * milliseconds before `npm ci`.
 *
 * A license outside ALLOWED can still pass, but only as a reviewed EXCEPTION naming the package,
 * the exact license string and the lockfiles the review covers. If that package later changes its
 * license, the exception stops matching and the check fails again: the review was of that
 * license, not of the package forever. An exception that matches nothing is reported, so a removed
 * dependency's exception gets deleted instead of lingering.
 *
 * Not covered: CocoaPods and Gradle dependencies (ios/ and android/ are generated at prebuild).
 *
 * Trust model: the lockfile's `license` field is taken as npm recorded it from the registry. The
 * integrity hash covers the tarball, not that field, so a hand-edited lockfile could claim MIT for
 * a GPL package. That is out of scope: this guards against a license arriving by accident, and a
 * lockfile edit is part of the reviewed diff, as an edit to ALLOWED or EXCEPTIONS would be.
 *
 * Not in package.json "scripts" on purpose: the fingerprint (preset `strict`) hashes that block,
 * so adding a script there would change the runtime version and cut existing builds off from OTA
 * updates. CI runs it directly.
 *
 * USAGE
 *   node scripts/check-licenses.mjs          # exit 0 = every package allowed or excepted
 *   node scripts/check-licenses.mjs --json   # machine-readable violations and stale exceptions
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Permissive licenses whose only obligation is attribution. SPDX identifiers. */
export const ALLOWED = new Set([
  '0BSD',
  'Apache-2.0',
  'BlueOak-1.0.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'CC-BY-4.0',
  'CC0-1.0',
  'ISC',
  'MIT',
  'MIT-0',
  'Python-2.0',
  'Unlicense',
]);

/** Recorded when a lockfile entry has no `license` field at all. */
export const NO_LICENSE = 'NONE';

const APP_LOCKFILES = ['package-lock.json'];

/**
 * Reviewed packages outside ALLOWED. `name` matches the package name; `license` must equal the
 * lockfile's string exactly; `lockfiles` lists the only lockfiles the review covers.
 */
export const EXCEPTIONS = [
  {
    name: /^lightningcss(-.+)?$/,
    license: 'MPL-2.0',
    lockfiles: APP_LOCKFILES,
    reason:
      'Build-time CSS compiler pulled in by @expo/metro-config. It is not shipped in the app bundle and is used unmodified, so MPL file-level obligations do not arise.',
  },
  {
    name: /^@prokizzle\/(expo-)?meditation-[a-z-]+$/,
    license: 'AGPL-3.0-only',
    lockfiles: APP_LOCKFILES,
    reason:
      'The meditation kit this template is built on, under the same AGPL-3.0-only license as the template itself. A fork that relicenses the app has to replace the kit or reach its own terms with its author.',
  },
];

/**
 * Whether an SPDX expression is satisfied by the allowlist: OR needs one allowed side, AND needs
 * every side, parentheses group. `WITH` exceptions and unknown tokens count as not allowed.
 */
export function isAllowedExpression(expression, allowed = ALLOWED) {
  const tokens = expression.match(/\(|\)|[^\s()]+/g) ?? [];
  let position = 0;

  const parseTerm = () => {
    const token = tokens[position++];
    if (token === '(') {
      const value = parseOr();
      if (tokens[position++] !== ')') throw new Error(`Unbalanced parentheses in "${expression}"`);
      return value;
    }
    if (token === undefined || token === ')' || token === 'AND' || token === 'OR') {
      throw new Error(`Malformed license expression "${expression}"`);
    }
    return allowed.has(token);
  };
  const parseAnd = () => {
    let value = parseTerm();
    while (tokens[position] === 'AND') {
      position++;
      value = parseTerm() && value;
    }
    return value;
  };
  const parseOr = () => {
    let value = parseAnd();
    while (tokens[position] === 'OR') {
      position++;
      value = parseAnd() || value;
    }
    return value;
  };

  try {
    const value = parseOr();
    return position === tokens.length && value;
  } catch {
    return false;
  }
}

/** The license string npm recorded, normalised: object form to its `type`, absent to NONE. */
export function licenseOf(entry) {
  const { license } = entry;
  if (typeof license === 'string' && license.trim().length > 0) return license.trim();
  if (license && typeof license === 'object' && typeof license.type === 'string') return license.type;
  return NO_LICENSE;
}

/**
 * Installed third-party packages from a lockfile v2/v3 `packages` map: name, version, license and
 * npm's `dev` flag. Skips the root entry and symlinked local packages.
 */
export function lockfilePackages(text) {
  const { lockfileVersion, packages } = JSON.parse(text);
  // A v1 lockfile has only a nested `dependencies` tree; reading it as an empty `packages` map
  // would report a pass over nothing. Anything newer than v3 is unknown. Refuse both.
  if (lockfileVersion !== 2 && lockfileVersion !== 3) {
    throw new Error(
      `unsupported lockfileVersion ${JSON.stringify(lockfileVersion)}; regenerate it with npm 7+ (lockfileVersion 2 or 3)`,
    );
  }
  if (!packages || typeof packages !== 'object' || Array.isArray(packages)) {
    throw new Error(`lockfileVersion ${lockfileVersion} but no \`packages\` map; the lockfile cannot be checked`);
  }
  return Object.entries(packages)
    .filter(([key, entry]) => key.includes('node_modules/') && !entry.link)
    .map(([key, entry]) => ({
      name: key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length),
      version: entry.version ?? '(unknown)',
      license: licenseOf(entry),
      dev: entry.dev === true,
    }));
}

function matchingException(pkg, lockfile, exceptions) {
  return (
    exceptions.find(
      (exception) =>
        exception.name.test(pkg.name) && exception.license === pkg.license && exception.lockfiles.includes(lockfile),
    ) ?? null
  );
}

/** An exception without a lockfile scope would apply everywhere, so refuse it outright. */
function assertScoped(exceptions) {
  for (const { name, license, lockfiles } of exceptions) {
    if (!Array.isArray(lockfiles) || lockfiles.length === 0) {
      throw new Error(`exception ${name} (${license}) must list the lockfiles it covers`);
    }
  }
}

/** Checks every lockfile. Returns the violations and the exceptions nothing matched. */
export function checkLockfiles(lockfiles, { allowed = ALLOWED, exceptions = EXCEPTIONS } = {}) {
  assertScoped(exceptions);
  const violations = [];
  const used = new Set();
  for (const { label, text } of lockfiles) {
    let packages;
    try {
      packages = lockfilePackages(text);
    } catch (error) {
      throw new Error(`${label}: ${error.message}`);
    }
    for (const pkg of packages) {
      if (isAllowedExpression(pkg.license, allowed)) continue;
      const exception = matchingException(pkg, label, exceptions);
      if (exception) {
        used.add(exception);
        continue;
      }
      violations.push({ lockfile: label, ...pkg });
    }
  }
  return { violations, unusedExceptions: exceptions.filter((exception) => !used.has(exception)) };
}

/** Every tracked package-lock.json, from git, so installs under node_modules are ignored. */
export function trackedLockfiles(root) {
  const output = execFileSync('git', ['ls-files', '-z', '--', ':(glob)**/package-lock.json', 'package-lock.json'], {
    cwd: root,
    encoding: 'utf8',
  });
  return [...new Set(output.split('\0').filter(Boolean))]
    .sort()
    .map((label) => ({ label, text: readFileSync(path.join(root, label), 'utf8') }));
}

function formatViolations(violations) {
  const lines = [`${violations.length} package(s) declare a license outside the allowlist:`];
  for (const v of violations) {
    lines.push(`  ${v.lockfile}: ${v.name}@${v.version} — ${v.license}${v.dev ? ' (dev)' : ''}`);
  }
  lines.push(
    'Replace the dependency, or, after review, add an exception with its reason to EXCEPTIONS in scripts/check-licenses.mjs.',
  );
  return lines.join('\n');
}

/**
 * Renders a check result. In --json mode stdout carries only the JSON document; notes about stale
 * exceptions go inside it and to stderr.
 */
export function report({ lockfiles, violations, unusedExceptions }, { json = false } = {}) {
  const stdout = [];
  const stderr = [];
  const notes = unusedExceptions.map(
    ({ name, license }) => `note: exception ${name} (${license}) matched nothing and can be removed.`,
  );
  if (json) {
    const stale = unusedExceptions.map(({ name, license }) => ({ name: String(name), license }));
    stdout.push(JSON.stringify({ violations, unusedExceptions: stale }, null, 2));
    stderr.push(...notes);
  } else {
    stdout.push(...notes);
  }
  if (violations.length > 0) {
    stderr.push(formatViolations(violations));
  } else if (!json) {
    stdout.push(`Licenses OK across ${lockfiles.length} lockfiles: ${lockfiles.map((l) => l.label).join(', ')}.`);
  }
  const join = (lines) => (lines.length > 0 ? `${lines.join('\n')}\n` : '');
  return { stdout: join(stdout), stderr: join(stderr), exitCode: violations.length > 0 ? 1 : 0 };
}

function main(argv) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const lockfiles = trackedLockfiles(root);
  if (lockfiles.length === 0) {
    process.stderr.write('No tracked package-lock.json found; refusing to report a pass over nothing.\n');
    process.exit(1);
  }
  let result;
  try {
    result = checkLockfiles(lockfiles);
  } catch (error) {
    process.stderr.write(`License check failed: ${error.message}\n`);
    process.exit(1);
  }
  const { stdout, stderr, exitCode } = report({ lockfiles, ...result }, { json: argv.includes('--json') });
  process.stdout.write(stdout);
  process.stderr.write(stderr);
  // exitCode rather than exit(), so a piped --json document is flushed in full.
  process.exitCode = exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
