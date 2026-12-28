/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * PlayerRoute wiring that a render test would need the whole native and catalog stack for. Each
 * expectation pins one shipped defect: no autoplay, a chunk silently dropped into silence, and
 * the HealthKit sheet on every open.
 */
const route = readFileSync(path.join(__dirname, 'PlayerRoute.tsx'), 'utf8');

describe('PlayerRoute wiring', () => {
  it('starts the session once prepared', () => {
    expect(route).toMatch(/autoplay = true,/);
    expect(route).toMatch(/metadata: sessionMetadata,\s*\/\/[^\n]*\n\s*autoplay,\s*\}\);/);
  });

  it('fails the load when a chunk cannot be resolved, instead of dropping it into silence', () => {
    expect(route).toMatch(/return resolveChunkSpecs\(chunks, \{/);
    expect(route).not.toMatch(/dropped chunk/);
    expect(route).toMatch(/console\.warn\('\[playback\] resolve-chunk-url failed', \{\s*chunkId: c\.id,/);
  });

  it('never asks for HealthKit as the player opens', () => {
    expect(route).not.toMatch(/requestHealthKitAuthorization/);
  });

  it('plays every session at its recorded length, with no talk or length control', () => {
    expect(route).toMatch(/const targetDurationMs = recordedMs;/);
    expect(route).not.toMatch(/'talk'|kind=\{|sessionLength|retargetSession|minutes/i);
  });
});

describe('PlayerRoute session length', () => {
  it('rings no closing bell', () => {
    expect(route).not.toMatch(/closingBell|withClosingBell|sessionBell/);
  });

  it("keeps the catalog floor's gap and closing room from two spoken chunks, the length the row shows", () => {
    expect(route).toMatch(
      /spoken\.length >= MIN_FLOORED_CHUNKS\s*\?\s*chunkedRecordedMs\(recorded, spoken, catalogFloor\.minGapMs, catalogFloor\.bellReserveMs\)/,
    );
  });
});
