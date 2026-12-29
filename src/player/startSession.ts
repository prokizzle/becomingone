// Loads one catalog meditation into the playback manager and docks the native player on it.
// Today, Library, Course and the player's own play button (after a relaunch) all start here.
import { MeditationPlayer } from '@prokizzle/expo-meditation-player';
import {
  type CatalogContent,
  type Chunk,
  type ChunkFloor,
  chunkedRecordedMs,
  MIN_FLOORED_CHUNKS,
  type Meditation,
} from '@prokizzle/meditation-catalog';
import {
  type ClosingBell,
  type PlaybackManager,
  redactUrl,
  resolveChunkSpecs,
  sessionArtworkUrl,
  sessionChunks,
  sessionBell,
  sessionMetadataFor,
  sessionTargetMs,
  withClosingBell,
} from '@prokizzle/meditation-playback';
import config from '../../meditation.config';
import { coverKeyForTheme, themeLabelFor } from '../theme/themes';
import {
  catalogFloor,
  closingBellPreference,
  content,
  LISTENER_ID,
  playbackManager,
  playbackStore,
  sessionLengthPreference,
} from '../wiring';
import { bundledBellUri } from './bellAsset';
import { createFindBell } from './closingBell';
import { type PlayerDock, playerDock } from './dock';
import { playerSettings } from './playerSettings';
import { createDefaultSessionMinutes } from './sessionLength';

/** Used only when the catalog lists neither a length nor chunk lengths for a meditation. */
const DEFAULT_SESSION_MS = 10 * 60 * 1000;
const FALLBACK_AMBIENT_LABEL = 'Soundscape';

export interface StartSessionDeps {
  content: Pick<CatalogContent, 'getMeditation' | 'getChunksForMeditation'>;
  manager: Pick<PlaybackManager, 'loadSession' | 'setAmbientUrl' | 'loadedChunks'>;
  floor: ChunkFloor;
  dock: PlayerDock;
  player: { open(): void };
  /** The closing bell while the listener's switch is on; undefined rings none. */
  findBell?: () => Promise<ClosingBell | null>;
  /** The length a session opens at when the caller chose none; null plays as recorded. */
  defaultMinutes: (lessonId: string, recordedMinutes: number) => Promise<number | null>;
}

export interface StartSessionOptions {
  /**
   * The chosen length in minutes, or null to play as recorded. Left out, `defaultMinutes`
   * decides (the length in progress, the saved session's, or the listener's default).
   */
  sessionMinutes?: number | null;
}

export type StartSession = (meditationId: string, options?: StartSessionOptions) => Promise<void>;

const isPlayableUrl = (url: string): boolean => /^(https?|file):\/\//i.test(url);
const redact = (url: string): string => redactUrl(url) ?? '[redacted]';

/** A chunk URL the engine can load as is: the catalog reader already made every path absolute. */
async function resolveChunkUrl(audioUrl: string): Promise<string> {
  if (isPlayableUrl(audioUrl)) return audioUrl;
  throw new Error(`not a playable URL: ${redact(audioUrl)}`);
}

const chunkDeps = {
  resolve: resolveChunkUrl,
  // Nothing is cached: catalog URLs are not signed.
  forget: () => undefined,
  report: (err: unknown, chunk: Chunk) => {
    console.warn('[player] chunk_url_failed', { chunkId: chunk.id, audioUrl: redact(chunk.audioUrl), err });
  },
  reportMissing: (missing: readonly Chunk[]) => {
    console.warn(`[player] ${missing.length} chunk(s) have no audio`, { chunkIds: missing.map((c) => c.id) });
  },
};

/**
 * The session's length: the meditation's listed length (or its chunks' sum), with the floor's
 * gaps between chunks and, from two spoken chunks, its closing room: the bell rings there when
 * the listener has it on, and the room is more silence when it is off.
 */
export function sessionLengthMs(meditation: Meditation, chunks: readonly Chunk[], floor: ChunkFloor): number {
  const rawSeconds =
    meditation.duration > 0 ? meditation.duration : chunks.reduce((sum, c) => sum + (c.duration || 0), 0);
  if (rawSeconds <= 0) return DEFAULT_SESSION_MS;
  const recorded = Math.round(rawSeconds * 1000);
  const spoken = chunks.map((c) => c.duration);
  return spoken.length >= MIN_FLOORED_CHUNKS
    ? chunkedRecordedMs(recorded, spoken, floor.minGapMs, floor.bellReserveMs)
    : chunkedRecordedMs(recorded, spoken, floor.minGapMs);
}

/** The meditation's ambient layer: a playable URL (or null, which hides the toggle) and its label. */
export function ambientFor(meditation: Meditation): { url: string | null; label: string } {
  const url = meditation.ambientUrl ?? config.player?.defaultAmbientPath;
  return {
    url: url && isPlayableUrl(url) ? url : null,
    label: meditation.ambientLabel ?? config.player?.defaultAmbientLabel ?? FALLBACK_AMBIENT_LABEL,
  };
}

/** Who the player names under the title, and the theme label beside it. */
export function sessionCredits(meditation: Meditation): { author: string; course: string } {
  return {
    author: meditation.author ?? config.app.name,
    course: meditation.theme ? themeLabelFor(meditation.theme) : 'Meditation',
  };
}

export function createStartSession(deps: StartSessionDeps): StartSession {
  return async (meditationId, options = {}) => {
    const [meditation, rawChunks] = await Promise.all([
      deps.content.getMeditation(meditationId),
      deps.content.getChunksForMeditation(meditationId),
    ]);
    if (!meditation) throw new Error(`Meditation not found: ${meditationId}`);
    const chunks = sessionChunks(meditation, rawChunks);
    // The cover resolves beside the chunks; it never fails and settles within a few seconds.
    const [specs, artworkUrl] = await Promise.all([
      resolveChunkSpecs(chunks, chunkDeps),
      sessionArtworkUrl({ lessonId: meditation.id, ownAsset: meditation.coverAsset, resolve: resolveChunkUrl }),
    ]);
    if (specs.length === 0) throw new Error(`Meditation ${meditationId} has no audio`);
    // A session in progress keeps the bell it loaded with; a new one reads the switch now. The
    // floor already keeps room for the bell, so the session's length does not change with it.
    const bell = await sessionBell(undefined, deps.findBell, deps.manager.loadedChunks(meditation.id));

    const recordedMs = sessionLengthMs(meditation, chunks, deps.floor);
    const chosen =
      options.sessionMinutes !== undefined
        ? options.sessionMinutes
        : await deps.defaultMinutes(meditation.id, recordedMs / 60_000);
    // The native player pads silence between chunks to reach a longer length, never a shorter one.
    const targetDurationMs = sessionTargetMs(recordedMs, chosen);
    const sessionMinutes = chosen !== null && targetDurationMs > recordedMs ? chosen : undefined;
    const { author, course } = sessionCredits(meditation);
    await deps.manager.loadSession({
      lessonId: meditation.id,
      snapshot: {
        lessonId: meditation.id,
        title: meditation.title,
        meta: `${author} · ${course}`,
        coverKey: coverKeyForTheme(meditation.theme),
        totalSeconds: Math.max(1, Math.round(targetDurationMs / 1000)),
        ...(sessionMinutes === undefined ? {} : { sessionMinutes }),
      },
      chunks: withClosingBell(specs, bell),
      targetDurationMs,
      metadata: sessionMetadataFor({ title: meditation.title, artist: author, artworkUrl }),
      autoplay: true,
    });
    deps.manager.setAmbientUrl(ambientFor(meditation).url);
    await deps.dock.mount();
    deps.player.open();
  };
}

/** Plays a catalog meditation in the native player. Rejects when it cannot load; nothing mounts then. */
export const startSession: StartSession = createStartSession({
  content,
  manager: playbackManager,
  floor: catalogFloor,
  dock: playerDock,
  player: MeditationPlayer,
  findBell: createFindBell({
    settings: playerSettings.closingBell,
    listenerId: LISTENER_ID,
    preference: closingBellPreference,
    localUri: bundledBellUri,
  }),
  defaultMinutes: createDefaultSessionMinutes({
    getState: () => playbackStore.getState(),
    preference: sessionLengthPreference,
    listenerId: LISTENER_ID,
  }),
});
