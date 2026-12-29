#!/usr/bin/env node
// Builds the closing bell: assets/sounds/bell.mp3, the sound a session ends with when the
// listener leaves the bell on (see src/player/closingBell.ts).
//
// The bell is synthesized here from a few sine partials, each fading out at its own rate, the way a
// struck bowl's overtones die away faster than its hum. No recording and no third-party audio go
// into it, so the file carries no license beyond the template's own. It lasts eight seconds, the
// room @prokizzle/meditation-catalog keeps for a closing bell (CLOSING_BELL_MS).
//
// Usage: node scripts/gen-bell.mjs   (needs ffmpeg on PATH)
// The encode carries no metadata, so running it again writes the same bytes.

import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const BELL_PATH = join(ROOT, 'assets/sounds/bell.mp3');

/** The bell's length: CLOSING_BELL_MS in @prokizzle/meditation-catalog. */
export const BELL_SECONDS = 8;
const SAMPLE_RATE = 44100;
/** The bell's pitch, in hertz. */
const FUNDAMENTAL_HZ = 432;

/** Each partial: its pitch as a multiple of the fundamental, its loudness and how fast it fades (per second). */
const PARTIALS = [
  { ratio: 0.5, gain: 0.18, decay: 0.45 },
  { ratio: 1, gain: 0.42, decay: 0.6 },
  { ratio: 2.76, gain: 0.2, decay: 1.1 },
  { ratio: 5.4, gain: 0.1, decay: 1.9 },
  { ratio: 8.93, gain: 0.05, decay: 3.2 },
];

/** How long the strike takes to reach full loudness, in seconds: long enough not to click. */
const ATTACK_SECONDS = 0.012;

/** The ffmpeg aevalsrc expression: the partials summed, under a short attack. */
export function bellExpression() {
  const partials = PARTIALS.map(
    ({ ratio, gain, decay }) => `${gain}*exp(-${decay}*t)*sin(2*PI*${(FUNDAMENTAL_HZ * ratio).toFixed(2)}*t)`,
  ).join('+');
  return `min(1,t/${ATTACK_SECONDS})*(${partials})`;
}

export function ffmpegArgs(outPath) {
  return [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    `aevalsrc='${bellExpression()}':s=${SAMPLE_RATE}:d=${BELL_SECONDS}`,
    // The tail fades to silence over the last second, so the bell never stops mid-ring.
    '-af',
    `afade=t=out:st=${BELL_SECONDS - 1}:d=1`,
    '-ac',
    '1',
    '-codec:a',
    'libmp3lame',
    '-b:a',
    '96k',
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
    outPath,
  ];
}

function main() {
  execFileSync('ffmpeg', ffmpegArgs(BELL_PATH), { stdio: 'inherit' });
  console.log(`gen-bell: ${BELL_SECONDS}s bell in ${BELL_PATH}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
