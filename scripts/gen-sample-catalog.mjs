#!/usr/bin/env node
// Builds the template's bundled sample catalog: assets/catalog/catalog.json beside
// assets/catalog/audio/<sha256>.mp3, the folder layout Meditation Studio writes.
//
// The sample is two courses of two lessons and two single meditations across the four default
// themes. Every lesson is a few seconds of sine tone (ffmpeg): no voice and no third-party audio.
// Each tone is stored under its own sha256, as Meditation Studio names audio. No covers are
// bundled, so every row shows the default cover. A generated module lists the files for Metro,
// which only bundles assets it sees in a static require().
//
// Usage: node scripts/gen-sample-catalog.mjs   (needs ffmpeg on PATH)
// Check the result with Meditation Studio's catalog check (see README, "Sample catalog").

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG_DIR = join(ROOT, 'assets/catalog');
const AUDIO_DIR = join(CATALOG_DIR, 'audio');
const ASSET_MODULE = join(ROOT, 'src/data/catalogAssets.generated.ts');

/** The catalog's name: the document says it, and every id starts with it and a hyphen. */
const CATALOG_NAME = 'sample';
/** Fixed, so regenerating the catalog changes no byte. */
const GENERATED_AT = '2026-12-28T00:00:00+00:00';
const AUTHOR = 'Sample';
/** Each tone's length in seconds. */
const TONE_SECONDS = 6;
/** First tone's pitch; each next tone steps up a whole tone so they sound distinct. */
const BASE_HZ = 220;
const WHOLE_TONE = 2 ** (2 / 12);

/** The sample content, in play order. Themes are the keys of the default `themes` in meditation.config.js. */
const COURSES = [
  {
    id: 'sample-calm-start',
    title: 'A Calm Start',
    description: 'Two short lessons to settle the breath and the mind.',
    lessons: [
      { id: 'sample-calm-start-lesson-1', title: 'Lesson 1: Noticing the breath', theme: 'breath', mantra: 'In, out' },
      { id: 'sample-calm-start-lesson-2', title: 'Lesson 2: Staying with one thing', theme: 'focus', mantra: 'Here' },
    ],
  },
  {
    id: 'sample-easing-into-sleep',
    title: 'Easing Into Sleep',
    description: 'Two short lessons for winding down at the end of the day.',
    lessons: [
      { id: 'sample-easing-into-sleep-lesson-1', title: 'Lesson 1: Letting the day go', theme: 'sleep', mantra: 'Rest' },
      { id: 'sample-easing-into-sleep-lesson-2', title: 'Lesson 2: A quiet body', theme: 'body', mantra: 'Soften' },
    ],
  },
];
const SINGLES = [
  { id: 'sample-body-scan', title: 'Body scan', theme: 'body', mantra: 'Ease' },
  { id: 'sample-focus-reset', title: 'Focus reset', theme: 'focus', mantra: 'Begin again' },
];

/** One mp3 sine tone, encoded without metadata so the bytes (and the sha256) are reproducible. */
function renderTone(path, hz) {
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=${hz.toFixed(2)}:sample_rate=44100:duration=${TONE_SECONDS}`,
      '-af',
      `afade=t=in:d=0.2,afade=t=out:st=${TONE_SECONDS - 0.4}:d=0.4,volume=0.4`,
      '-ac',
      '1',
      '-codec:a',
      'libmp3lame',
      '-b:a',
      '64k',
      '-map_metadata',
      '-1',
      '-id3v2_version',
      '0',
      '-write_xing',
      '0',
      '-fflags',
      '+bitexact',
      '-flags:a',
      '+bitexact',
      path,
    ],
    { stdio: 'inherit' },
  );
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Renders one tone, stores it under its sha256 and returns its catalog-relative path. */
function storeTone(workDir, index) {
  const scratch = join(workDir, `tone-${index}.mp3`);
  renderTone(scratch, BASE_HZ * WHOLE_TONE ** index);
  const bytes = readFileSync(scratch);
  const name = `${sha256(bytes)}.mp3`;
  writeFileSync(join(AUDIO_DIR, name), bytes);
  return `audio/${name}`;
}

/** A whole-audio meditation row, with every column Meditation Studio writes. */
function meditationRow(item, audioPath) {
  return {
    id: item.id,
    title: item.title,
    theme: item.theme,
    has_chunks: false,
    duration: TONE_SECONDS,
    audio_url: audioPath,
    cover_asset: null,
    mantra: item.mantra,
    author: AUTHOR,
    ambient_url: null,
    ambient_label: null,
  };
}

function courseRow(course, index) {
  return {
    id: course.id,
    title: course.title,
    meditation_ids: course.lessons.map((lesson) => lesson.id),
    description: course.description,
    cover_asset: null,
    sort_order: index + 1,
    published_at: GENERATED_AT,
  };
}

function buildCatalog(workDir) {
  const lessons = COURSES.flatMap((course) => course.lessons);
  const meditations = [...lessons, ...SINGLES].map((item, index) => meditationRow(item, storeTone(workDir, index)));
  return {
    schema: 1,
    catalog: CATALOG_NAME,
    generated_at: GENERATED_AT,
    meditations: meditations.sort((a, b) => a.id.localeCompare(b.id)),
    chunks: [],
    courses: COURSES.map(courseRow),
    talks: [],
    course_sessions: [],
  };
}

function writeAssetModule(names) {
  const entries = names.map((n) => `  'audio/${n}': require('../../assets/catalog/audio/${n}'),`).join('\n');
  writeFileSync(
    ASSET_MODULE,
    `// Generated by scripts/gen-sample-catalog.mjs. Do not edit.\n` +
      `// The bundled catalog's files, keyed by their path relative to catalog.json.\n` +
      `import catalog from '../../assets/catalog/catalog.json';\n\n` +
      `export const catalogDocument: unknown = catalog;\n\n` +
      `export const catalogFiles: Record<string, number> = {\n${entries}\n};\n`,
  );
}

function main() {
  rmSync(AUDIO_DIR, { recursive: true, force: true });
  mkdirSync(AUDIO_DIR, { recursive: true });
  const workDir = mkdtempSync(join(tmpdir(), 'gen-sample-catalog-'));
  try {
    const catalog = buildCatalog(workDir);
    writeFileSync(join(CATALOG_DIR, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);
    const names = readdirSync(AUDIO_DIR).sort();
    writeAssetModule(names);
    console.log(`gen-sample-catalog: ${names.length} tones of ${TONE_SECONDS}s in ${AUDIO_DIR}`);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

main();
