#!/usr/bin/env node
// Brand gate: fails when a name from a private denylist shows up in the tree.
//
// The denylist is not in the repo, so the published gate names nothing. It comes from the
// BRAND_DENYLIST environment variable (CI sets it from a repository secret) or, if that is unset,
// from a git-ignored .brand-denylist file at the root. One entry per line: a regex source, matched
// case-insensitively, or `/source/flags` to choose the flags. Blank lines and lines that start
// with `#` are skipped. With no denylist the gate prints a notice and passes, so forks and apps
// made from the template are not blocked.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DENYLIST_ENV = 'BRAND_DENYLIST';
export const DENYLIST_FILE = '.brand-denylist';

/** Folders that are not source: dependencies, build output, generated project files, tooling state. */
const SKIPPED_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'Derived', 'Pods', '.superpowers', '.opencode', '.gradle', '.expo', 'coverage', 'ios', 'android']);
/** The local denylist spells the names out; it is git-ignored, but a walk without git would see it. */
const SELF_FILES = new Set([DENYLIST_FILE]);
/**
 * The build plan records the history decisions, so it is not scanned. It never ships in a
 * generated app: create-expo drops dot paths when it extracts a GitHub template, and
 * scripts/init.mjs deletes .docs/ for projects started with "Use this template".
 */
const HISTORY_DIR = '.docs/';

const FLAGGED_ENTRY = /^\/(.+)\/([a-z]*)$/;

/**
 * Parses denylist text into `{ label, pattern }` terms. Labels are entry numbers, so a report
 * (for example a public CI log) does not repeat the names. Throws on an invalid regex.
 */
export function parseDenylist(text) {
  const terms = [];
  (text ?? '').split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) return;
    const flagged = FLAGGED_ENTRY.exec(line);
    const [source, flags] = flagged ? [flagged[1], flagged[2]] : [line, 'i'];
    try {
      terms.push({ label: `denylist entry ${index + 1}`, pattern: new RegExp(source, flags.replace(/[gy]/g, '')) });
    } catch (error) {
      throw new Error(`check:brand: denylist line ${index + 1} is not a valid regex: ${error.message}`);
    }
  });
  return terms;
}

/** The denylist text from the environment, else from `root/.brand-denylist`, else null. */
export function loadDenylist(root, env = process.env) {
  const fromEnv = env[DENYLIST_ENV];
  if (fromEnv && fromEnv.trim() !== '') return fromEnv;
  const file = join(root, DENYLIST_FILE);
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}

function walk(root, dir = root) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (SKIPPED_DIRS.has(name)) continue;
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) out.push(...walk(root, full));
    else if (info.isFile()) out.push(relative(root, full).split(sep).join('/'));
  }
  return out;
}

function listFiles(root) {
  let raw;
  try {
    raw = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return walk(root);
  }
  return raw
    .split('\0')
    .filter(Boolean)
    .filter((f) => existsSync(join(root, f)) && !f.split('/').some((part) => SKIPPED_DIRS.has(part)));
}

/** Every match of `terms` in `root`, as `{ file, line, term }`. */
export function checkBrand(root, terms) {
  const hits = [];
  if (terms.length === 0) return hits;
  for (const file of listFiles(root)) {
    if (SELF_FILES.has(file) || file.startsWith(HISTORY_DIR)) continue;
    const buf = readFileSync(join(root, file));
    if (buf.includes(0)) continue;
    buf
      .toString('utf8')
      .split('\n')
      .forEach((text, index) => {
        for (const { label, pattern } of terms) {
          if (pattern.test(text)) hits.push({ file, line: index + 1, term: label });
        }
      });
  }
  return hits;
}

function main() {
  const root = process.argv[2] ?? process.cwd();
  const text = loadDenylist(root);
  if (text === null) {
    console.log(`check:brand: skipped (no denylist; set ${DENYLIST_ENV} or add ${DENYLIST_FILE})`);
    return;
  }
  const terms = parseDenylist(text);
  const hits = checkBrand(root, terms);
  for (const h of hits) console.error(`${h.file}:${h.line}: ${h.term}`);
  if (hits.length > 0) {
    console.error(`\ncheck:brand failed: ${hits.length} forbidden name(s).`);
    process.exit(1);
  }
  console.log(`check:brand: clean (${terms.length} term(s))`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
}
