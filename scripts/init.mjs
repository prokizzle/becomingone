#!/usr/bin/env node
// Replaces the template placeholders for people who started from "Use this template" on GitHub
// (create-expo-app does the same renaming itself, through .create-expo.json).
//
//   npm run init -- --name "My App" --id com.me.myapp
//
// Then deletes .create-expo.json and gitignore, which only create-expo-app needs, and .docs/, the
// internal build docs that GitHub copies into every repo made with "Use this template".
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TARGET_FILES = ['app.json', 'meditation.config.js'];
const LEFTOVER_FILES = ['.create-expo.json', 'gitignore'];
/** Internal build docs. create-expo drops dot folders, but "Use this template" copies them. */
const INTERNAL_DIRS = ['.docs'];
const PLACEHOLDER_ID = 'com.example.helloworld';
const PLACEHOLDER_NAME = 'Hello App Display Name';
const PLACEHOLDER_PASCAL = 'HelloWorld';
const PLACEHOLDER_LOWER = 'helloworld';
const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;

/** Words of the display name as lowercase letters and digits, e.g. "My App" gives "myapp". */
function lowerToken(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** "My App" gives "MyApp". */
function pascalToken(name) {
  return name
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('');
}

/** JS string literals in meditation.config.js are single-quoted, so escape for those. */
function escapeSingleQuoted(value) {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/** The replacement for each placeholder, longest first so `com.example.helloworld` wins. */
export function replacements(name, id) {
  const lower = lowerToken(name);
  if (!lower) throw new Error('--name must contain at least one letter or digit');
  if (!ID_PATTERN.test(id)) {
    throw new Error(`--id must look like com.me.myapp (letters, digits, underscores, dot-separated); got "${id}"`);
  }
  return [
    [PLACEHOLDER_ID, id],
    [PLACEHOLDER_NAME, name],
    [PLACEHOLDER_PASCAL, pascalToken(name)],
    [PLACEHOLDER_LOWER, lower],
  ];
}

/**
 * Apply the replacements to the target files, then delete the files only create-expo-app uses
 * and the internal build docs.
 */
export function init({ root, name, id }) {
  const pairs = replacements(name, id);
  for (const file of TARGET_FILES) {
    const path = join(root, file);
    if (!existsSync(path)) continue;
    const quote = file.endsWith('.json') ? (s) => JSON.stringify(s).slice(1, -1) : escapeSingleQuoted;
    let text = readFileSync(path, 'utf8');
    for (const [from, to] of pairs) text = text.split(from).join(quote(to));
    writeFileSync(path, text);
  }
  for (const file of LEFTOVER_FILES) rmSync(join(root, file), { force: true });
  for (const dir of INTERNAL_DIRS) rmSync(join(root, dir), { recursive: true, force: true });
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    if (!key.startsWith('--') || argv[i + 1] === undefined) throw new Error(`Unexpected argument "${key}"`);
    out[key.slice(2)] = argv[i + 1];
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { name, id } = parseArgs(process.argv.slice(2));
    if (!name) throw new Error('--name "My App" is required');
    if (!id) throw new Error('--id com.me.myapp is required');
    init({ root: process.cwd(), name, id });
    console.log(`Initialized "${name}" (${id}).`);
  } catch (error) {
    console.error(`init: ${error.message}`);
    process.exit(1);
  }
}
