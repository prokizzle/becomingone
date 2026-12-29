import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BELL_SECONDS, bellExpression, ffmpegArgs } from './gen-bell.mjs';

describe('gen-bell', () => {
  it('rings for eight seconds, the room the kit keeps for a closing bell', () => {
    assert.equal(BELL_SECONDS, 8);
    const args = ffmpegArgs('/tmp/out.mp3');
    assert.ok(args.some((a) => a.includes(`d=${BELL_SECONDS}`)), 'the source is BELL_SECONDS long');
  });

  it('is a sum of decaying sine partials, with no input file', () => {
    const expr = bellExpression();
    assert.match(expr, /sin\(2\*PI\*/);
    assert.match(expr, /exp\(-/);
    const args = ffmpegArgs('/tmp/out.mp3');
    assert.equal(args[args.indexOf('-f') + 1], 'lavfi');
  });

  it('encodes without metadata, so the same script writes the same bytes', () => {
    const args = ffmpegArgs('/tmp/out.mp3');
    for (const flag of ['-map_metadata', '-id3v2_version', '-fflags', '-flags:a']) assert.ok(args.includes(flag), flag);
    assert.equal(args.at(-1), '/tmp/out.mp3');
  });
});
