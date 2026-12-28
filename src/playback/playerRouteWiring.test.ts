/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * PlayerRoute wiring that a render test would need the whole native and catalog stack for. Each
 * expectation pins one shipped defect: no autoplay, a chunk silently dropped into silence, the
 * HealthKit sheet on every open, and a re-sign that only ran while the player was mounted.
 */
const route = readFileSync(path.join(__dirname, 'PlayerRoute.tsx'), 'utf8');

describe('PlayerRoute wiring', () => {
  it('starts the session once prepared, and hands the manager its re-signer', () => {
    expect(route).toMatch(/autoplay = true,/);
    expect(route).toMatch(/metadata: sessionMetadata,\s*\/\/[^\n]*\n\s*autoplay,\s*\.\.\.\(resign \? \{ resign \} : \{\}\),/);
    expect(route).not.toMatch(/useResignOnFailure/);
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

describe('PlayerRoute closing bell (SAT-146) and minimum gap (SAT-142)', () => {
  it('ends the loaded chunks with the bell, and its re-signer keeps it', () => {
    expect(route).toMatch(/sessionBell\(undefined, findClosingBell, playbackManager\.loadedChunks\(meditation\.id\)\),/);
    expect(route).toMatch(/setChunkSpecs\(withClosingBell\(specs, bell\)\);/);
    expect(route).toMatch(/withBell\(resignerFor\(sessionChunks\(detail\.data\.meditation, detail\.data\.chunks\)\), closingBell\)/);
  });

  it('counts the bell and the catalog\'s minimum gap in the session length', () => {
    expect(route).toMatch(/closingBell \? \[\.\.\.spoken, closingBell\.durationMs \/ 1000\] : spoken,\s*CHUNK_MIN_GAP_MS,/);
  });

  it('keeps the bell\'s room from two spoken chunks, bell on or off, the length the row shows (review of #1225)', () => {
    expect(route).toMatch(/spoken\.length >= MIN_FLOORED_CHUNKS\s*\?\s*chunkedRecordedMs\(recorded, spoken, CHUNK_MIN_GAP_MS, CHUNK_BELL_RESERVE_MS\)/);
    const content = readFileSync(path.join(__dirname, '../supabase/content.ts'), 'utf8');
    expect(content).toMatch(/flooredMeditation\(m, CHUNK_SESSION_FLOOR_MS, durations\.get\(m\.id\) \?\? \[\], CHUNK_MIN_GAP_MS, CHUNK_BELL_RESERVE_MS\)/);
  });

});
