import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ChunkSpec } from '@feelingmindful/meditation-audio';
import { type Chunk, type Meditation, MIN_FLOORED_CHUNKS, chunkedRecordedMs } from '@prokizzle/meditation-catalog';
import {
  Player,
  type PlayerProps,
  type LessonContent,
  type PlayerAmbientController,
  type PlayerPlaybackController,
} from '../screens/Player';
import { type MeditationDetail, useMeditationDetail } from '../data/catalogHooks';
import type { AsyncResult } from '../data/asyncResult';
import { catalogFloor } from '../wiring';
import { playbackManager } from '../playback/manager';
import { playbackLog } from '../playback/log';
import { redactUrl } from '../playback/redactUrl';
import { usePlaybackStore } from '../playback/store';
import {
  selectAmbientAvailable,
  selectAmbientOn,
  selectIsPlaying,
  selectProgress,
} from '../playback/selectors';
import config from '../../meditation.config';
import type { CoverKind } from '../theme/tokens';
import { coverKeyForTheme, themeLabelFor as configuredThemeLabel } from '../theme/themes';
import { sessionChunks } from './sessionChunks';
import { sessionMetadataFor } from './sessionMetadata';
import { sessionArtworkUrl } from './artworkUrl';
import { resolveChunkSpecs } from './resolveChunkSpecs';
import { playerStatus } from './playerStatus';

const DEFAULT_TARGET_DURATION_MS = 10 * 60 * 1000;

const DEFAULT_AMBIENT_PATH: string | undefined =
  config.player?.defaultAmbientPath ?? 'ambient/rain-loop.mp3';
const DEFAULT_AMBIENT_LABEL = config.player?.defaultAmbientLabel ?? 'Rain';

function coverKindFor(theme: string | undefined): CoverKind {
  return coverKeyForTheme(theme);
}

function themeLabelFor(theme: string | undefined): string {
  if (!theme) return 'Meditation';
  return configuredThemeLabel(theme);
}

function mapToLesson(
  meditation: Meditation,
  targetDurationMs: number,
  appName: string,
): LessonContent {
  return {
    id: meditation.id,
    eyebrow: 'Now Playing',
    title: meditation.title,
    author: meditation.author ?? appName,
    course: themeLabelFor(meditation.theme),
    coverKind: coverKindFor(meditation.theme),
    mantra: meditation.mantra ?? '',
    elapsedSeconds: 0,
    totalSeconds: Math.max(1, Math.round(targetDurationMs / 1000)),
  };
}

const redact = (url: string): string => redactUrl(url) ?? '[redacted]';

/**
 * A playable URL for a stored audio value. The catalog reader resolves every catalog path to an
 * absolute URL, so only an http(s) or file URL plays; anything else (such as a bare default
 * ambient path) has no audio, and the caller hides it or fails the load.
 */
async function resolveChunkUrl(audioUrl: string): Promise<string> {
  if (/^(https?|file):\/\//i.test(audioUrl)) return audioUrl;
  throw new Error(`not a playable URL: ${redact(audioUrl)}`);
}

async function toChunkSpecs(chunks: readonly Chunk[]): Promise<ChunkSpec[]> {
  playbackLog('info', 'toChunkSpecs: input', { total: chunks.length });
  // A chunk that fails fails the whole load (visible error state), never silence.
  return resolveChunkSpecs(chunks, {
    resolve: async (audioUrl) => resolveChunkUrl(audioUrl),
    // Nothing is cached: catalog URLs are not signed.
    forget: () => undefined,
    report: (err, c) => {
      playbackLog('error', 'toChunkSpecs: chunk failed after a retry', {
        chunkId: c.id,
        error: err instanceof Error ? err.message : String(err),
      });
      console.warn('[playback] resolve-chunk-url failed', {
        chunkId: c.id,
        audioUrl: redact(c.audioUrl),
        meditationId: c.meditationId,
      });
    },
    // A chunk with no audio becomes silence in the composed session; make that visible.
    reportMissing: (missing) => {
      const chunkIds = missing.map((c) => c.id);
      playbackLog('error', 'toChunkSpecs: chunks with no audio skipped', { chunkIds });
      console.warn(`[playback] ${missing.length} chunk(s) have no audio`, {
        chunkIds,
        meditationId: missing[0]?.meditationId,
      });
    },
  });
}

export default function PlayerRoute({
  PlayerView = Player,
  appName = config.app.name,
  defaultAmbientPath = DEFAULT_AMBIENT_PATH,
  useDetail = useMeditationDetail,
  findCover,
  autoplay = true,
}: {
  PlayerView?: ComponentType<PlayerProps>;
  appName?: string;
  defaultAmbientPath?: string | null;
  /** Loads what this route plays. Fixed per route: it is called as a hook. */
  useDetail?: (id: string | null | undefined) => AsyncResult<MeditationDetail>;
  /**
   * The cover the app shows for this lesson (a session's cover wins over the lesson's own), as a
   * URL. Handed to the native engine as lock-screen artwork.
   * Without it the lesson's own cover is used; without either, the engine shows the app icon.
   */
  findCover?: (lessonId: string, ownAsset: string | undefined) => Promise<string | undefined>;
  /**
   * Start the session as soon as it is prepared (default). Reopening the player for the session
   * already loaded keeps its play/pause state: the manager plays only after a fresh prepare.
   */
  autoplay?: boolean;
}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const detail = useDetail(id);

  const [resolving, setResolving] = useState(true);
  const [chunkSpecs, setChunkSpecs] = useState<readonly ChunkSpec[]>([]);
  const [artworkUrl, setArtworkUrl] = useState<string | undefined>(undefined);

  useEffect(() => {
    playbackLog('info', 'detail effect', { id, status: detail.status });
    // Drop stale specs whenever the lesson id changes.
    setChunkSpecs([]);
    setArtworkUrl(undefined);
    setResolving(detail.status !== 'error');
    if (detail.status !== 'ready') {
      playbackLog('info', 'detail: not ready, returning');
      return;
    }
    // useMeditationDetail keeps the prior meditation in `detail.data`
    // until the next fetch resolves. Skip running toChunkSpecs on the
    // outgoing meditation — it would just be wasted async work that we
    // immediately discard once the fresh data lands.
    if (detail.data.meditation.id !== id) {
      playbackLog('info', 'detail: id mismatch', {
        routeId: id,
        detailId: detail.data.meditation.id,
      });
      return;
    }
    playbackLog('info', 'detail: ready', {
      chunks: detail.data.chunks.length,
      meditationId: detail.data.meditation.id,
    });
    let cancelled = false;
    (async () => {
      try {
        const meditation = detail.data.meditation;
        // The cover resolves beside the chunks, so the session loads once with its artwork; it
        // never fails and settles within ARTWORK_TIMEOUT_MS.
        const [specs, artwork] = await Promise.all([
          toChunkSpecs(sessionChunks(meditation, detail.data.chunks)),
          sessionArtworkUrl({ lessonId: meditation.id, ownAsset: meditation.coverAsset, findCover }),
        ]);
        playbackLog('info', 'toChunkSpecs: done', { specs: specs.length, artwork: !!artwork });
        if (!cancelled) {
          setArtworkUrl(artwork);
          setChunkSpecs(specs);
          setResolving(false);
        }
      } catch (err) {
        playbackLog('error', 'toChunkSpecs: threw', {
          error: err instanceof Error ? err.message : String(err),
        });
        if (!cancelled) { setChunkSpecs([]); setResolving(false); }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, detail, findCover]);

  // Compose to the meditation's own audio length (raw seconds) so the scrubber
  // total and session length match the actual content instead of a flat
  // 10-minute default. Falls back to summing chunk durations, then to the
  // default when no data. The session plays at its recorded length.
  const recordedMs = useMemo(() => {
    if (detail.status !== 'ready' || detail.data.meditation.id !== id) {
      return DEFAULT_TARGET_DURATION_MS;
    }
    const rawSeconds =
      detail.data.meditation.duration > 0
        ? detail.data.meditation.duration
        : detail.data.chunks.reduce((sum, c) => sum + (c.duration || 0), 0);
    if (rawSeconds <= 0) return DEFAULT_TARGET_DURATION_MS;
    // The catalog already floored a chunk-built meditation's listed length (config.catalog.floor);
    // the chunks also keep the floor's minimum gap between them, and from two spoken chunks its
    // closing room, so the player and the row agree on one length. No bell rings in that room: it
    // is silence. A lone chunk plays no longer than its speech.
    const recorded = Math.round(rawSeconds * 1000);
    const spoken = sessionChunks(detail.data.meditation, detail.data.chunks).map((c) => c.duration);
    return spoken.length >= MIN_FLOORED_CHUNKS
      ? chunkedRecordedMs(recorded, spoken, catalogFloor.minGapMs, catalogFloor.bellReserveMs)
      : chunkedRecordedMs(recorded, spoken, catalogFloor.minGapMs);
  }, [id, detail]);
  const targetDurationMs = recordedMs;

  // Per-meditation ambient soundscape, falling back to the app default when the
  // meditation doc doesn't specify one.
  const ambientPath: string | undefined =
    detail.status === 'ready' && detail.data.meditation.id === id
      ? (detail.data.meditation.ambientUrl ?? defaultAmbientPath ?? undefined)
      : defaultAmbientPath ?? undefined;
  const ambientLabel =
    (detail.status === 'ready' && detail.data.meditation.id === id
      ? detail.data.meditation.ambientLabel
      : undefined) ?? (defaultAmbientPath ? DEFAULT_AMBIENT_LABEL : 'Soundscape');

  const [ambientResolvedUrl, setAmbientResolvedUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    // Clear any prior lesson's resolved ambient while the new path resolves, so
    // the publish effect can't re-push a stale URL on navigation.
    setAmbientResolvedUrl(undefined);
    if (!ambientPath) {
      setAmbientResolvedUrl(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const url = await resolveChunkUrl(ambientPath);
        if (!cancelled) setAmbientResolvedUrl(url);
      } catch {
        if (!cancelled) setAmbientResolvedUrl(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, ambientPath]);

  // Push the ambient URL into the manager whenever it resolves; the manager
  // hides it from the UI until the URL is set. Keyed only on the resolved URL —
  // the resolve effect above re-runs per lesson (clearing to undefined first),
  // so this fires on every real change without republishing a stale URL on a
  // bare `id` change.
  useEffect(() => {
    if (ambientResolvedUrl !== undefined) {
      playbackManager.setAmbientUrl(ambientResolvedUrl);
    }
  }, [ambientResolvedUrl]);

  const lesson = useMemo<LessonContent | undefined>(() => {
    if (detail.status !== 'ready') return undefined;
    if (detail.data.meditation.id !== id) return undefined;
    return mapToLesson(detail.data.meditation, targetDurationMs, appName);
  }, [id, detail, targetDurationMs, appName]);

  const sessionMetadata = useMemo(
    () =>
      sessionMetadataFor({
        title: detail.status === 'ready' ? detail.data.meditation.title : appName,
        artist:
          detail.status === 'ready'
            ? (detail.data.meditation.author ?? appName)
            : appName,
        artworkUrl,
      }),
    [detail, appName, artworkUrl],
  );

  // HealthKit is never requested here: the system sheet would cover the session as it starts and
  // race its prepare. The manager asks once, after the first meditation finishes.

  // Bind the route to whatever lesson it's pointing at. The manager
  // no-ops if the SDK already has this lessonId loaded — relaunches +
  // re-opens via MiniPlayer reuse the same engine state.
  useEffect(() => {
    playbackLog('info', 'loadSession gate', { hasId: !!id, hasLesson: !!lesson, specs: chunkSpecs.length });
    if (!id || !lesson || chunkSpecs.length === 0) return;
    void playbackManager.loadSession({
      lessonId: lesson.id,
      snapshot: {
        lessonId: lesson.id,
        title: lesson.title,
        meta: `${lesson.author}${lesson.course ? ` · ${lesson.course}` : ''}`,
        coverKind: lesson.coverKind,
        totalSeconds: lesson.totalSeconds,
      },
      chunks: chunkSpecs,
      targetDurationMs,
      metadata: sessionMetadata,
      // Plays once prepared; a re-bind of the loaded session (mini player) never restarts it.
      autoplay,
    });
    // NB: no cleanup. Audio survives this route unmounting so the user
    // can keep listening while browsing Library / Home.
  }, [id, lesson, chunkSpecs, targetDurationMs, sessionMetadata, autoplay]);

  // Mirror live SDK state into the UI by reading the store the manager
  // writes to.
  const playbackState = usePlaybackStore(s => s.playbackState);
  const isPlaying = usePlaybackStore(selectIsPlaying);
  const progress = usePlaybackStore(selectProgress);
  const ambientAvailable = usePlaybackStore(selectAmbientAvailable);
  const ambientOn = usePlaybackStore(selectAmbientOn);

  const playback: PlayerPlaybackController | undefined =
    chunkSpecs.length > 0
      ? {
          isPlaying,
          progress,
          onTogglePlay: () => {
            void playbackManager.toggle();
          },
          onSeek: (fraction: number) => {
            playbackManager.seek(fraction);
          },
        }
      : undefined;

  const ambient: PlayerAmbientController | undefined = ambientAvailable
    ? {
        isOn: ambientOn,
        label: ambientLabel,
        onToggle: () => {
          void playbackManager.ambientToggle();
        },
      }
    : undefined;

  return (
    <PlayerView
      status={playerStatus({
        detailFailed: detail.status === 'error',
        resolving,
        hasChunks: chunkSpecs.length > 0,
        hasLesson: !!lesson,
        playbackState,
      })}
      lessonId={id}
      lesson={lesson}
      playback={playback}
      ambient={ambient}
      onClose={() => router.back()}
      onEndSession={async () => {
        await playbackManager.stop();
        router.back();
      }}
    />
  );
}
