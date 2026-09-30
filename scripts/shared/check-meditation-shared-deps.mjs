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
 * Usage (from the repo root, after `npm ci --legacy-peer-deps` in either app):
 *   node scripts/check-meditation-shared-deps.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SDK_OWNED_PATTERNS = [/^expo$/, /^expo-/, /^@expo\//, /^@react-native\//, /^react$/, /^react-dom$/, /^react-native$/];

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
  return Object.keys(bo)
    .filter((name) => !isSdkOwned(name, sdkNames))
    .sort()
    .filter((name) => !(name in sh) || normalize(bo[name], boDir) !== normalize(sh[name], shDir))
    .map((name) => ({ name, becomingone: bo[name], shanks: sh[name] ?? null }));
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

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const boDir = join(root, 'apps/becomingone');
  const shDir = join(root, 'apps/shanks-awareness');
  const sdkNames = sdkModuleNames([shDir, boDir]);
  if (sdkNames === null) {
    console.error('expo is not installed in apps/shanks-awareness or apps/becomingone, so SDK-owned');
    console.error('packages cannot be told apart. Run `npm ci --legacy-peer-deps` in either app first.');
    process.exitCode = 2;
    return;
  }
  const mismatches = sharedDepMismatches(
    readJson(join(boDir, 'package.json')),
    readJson(join(shDir, 'package.json')),
    boDir,
    shDir,
    sdkNames,
  );
  if (mismatches.length === 0) {
    console.log('Shanks and BecomingOne declare their shared runtime dependencies identically.');
    return;
  }
  console.error('Shanks and BecomingOne disagree on shared runtime dependencies (GOO-795):');
  for (const { name, becomingone, shanks } of mismatches) {
    console.error(`  ${name}: becomingone ${becomingone}, shanks-awareness ${shanks ?? 'missing'}`);
  }
  console.error('Declare the same range in both apps/*/package.json and reinstall both.');
  process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
