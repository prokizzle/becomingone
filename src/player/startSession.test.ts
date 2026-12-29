import type { CatalogContent, Chunk, Meditation } from '@prokizzle/meditation-catalog';
import { STANDARD_FLOOR } from '@prokizzle/meditation-catalog';
import { MeditationPlayer } from '@prokizzle/expo-meditation-player';
import { type ChunkSpec, CLOSING_BELL_CHUNK_ID, type ClosingBell, type LoadSessionArgs } from '@prokizzle/meditation-playback';
import { createPlayerDock } from './dock';
import { createStartSession } from './startSession';
import { PLAYER_BAR, PLAYER_FULL } from './viewNames';

// The bound startSession reads the app's wiring; these tests build their own.
jest.mock('../wiring', () => ({}));

const single: Meditation = {
  id: 'arriving',
  title: 'Arriving',
  theme: 'breath',
  hasChunks: false,
  duration: 300,
  audioUrl: 'https://catalog.example/arriving.mp3',
  author: 'A guide',
  mantra: 'Breathe.',
};

function fakeContent(meditations: Meditation[], chunks: Chunk[] = []) {
  return {
    getMeditation: jest.fn(async (id: string) => meditations.find((m) => m.id === id) ?? null),
    getChunksForMeditation: jest.fn(async (id: string) => chunks.filter((c) => c.meditationId === id)),
  } satisfies Pick<CatalogContent, 'getMeditation' | 'getChunksForMeditation'>;
}

function fakeManager(loaded?: readonly ChunkSpec[]) {
  return {
    loadSession: jest.fn(async (_args: LoadSessionArgs) => undefined),
    setAmbientUrl: jest.fn(),
    loadedChunks: jest.fn((_lessonId: string) => loaded),
  };
}

const BELL: ClosingBell = { url: 'file:///bundle/bell.mp3', durationMs: 8000 };

interface BuildOptions {
  findBell?: () => Promise<ClosingBell | null>;
  loaded?: readonly ChunkSpec[];
  defaultMinutes?: (lessonId: string, recordedMinutes: number) => Promise<number | null>;
}

function build(meditations: Meditation[] = [single], options: BuildOptions = {}) {
  const content = fakeContent(meditations);
  const manager = fakeManager(options.loaded);
  const start = createStartSession({
    content,
    manager,
    floor: STANDARD_FLOOR,
    dock: createPlayerDock(MeditationPlayer),
    player: MeditationPlayer,
    findBell: options.findBell,
    defaultMinutes: options.defaultMinutes ?? (async () => null),
  });
  return { content, manager, start };
}

const loadedArgs = (manager: ReturnType<typeof fakeManager>) => manager.loadSession.mock.calls[0][0];

beforeEach(() => {
  jest.clearAllMocks();
});

describe('startSession', () => {
  it('loads the session with targetDurationMs equal to the recorded length', async () => {
    const { manager, start } = build();
    await start('arriving');
    expect(manager.loadSession).toHaveBeenCalledTimes(1);
    const args = manager.loadSession.mock.calls[0][0];
    expect(args.lessonId).toBe('arriving');
    expect(args.targetDurationMs).toBe(300_000);
    expect(args.snapshot).toMatchObject({ lessonId: 'arriving', title: 'Arriving', totalSeconds: 300, coverKey: 'breath' });
    expect(args.chunks.map((c) => c.url)).toEqual(['https://catalog.example/arriving.mp3']);
    expect(args.autoplay).toBe(true);
  });

  it('mounts and opens the native player', async () => {
    const { manager, start } = build();
    await start('arriving');
    expect(MeditationPlayer.mount).toHaveBeenCalledWith({
      barComponent: PLAYER_BAR,
      playerComponent: PLAYER_FULL,
    });
    expect(MeditationPlayer.open).toHaveBeenCalledTimes(1);
    // The session is loaded before the player shows it.
    expect(manager.loadSession.mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(MeditationPlayer.mount).mock.invocationCallOrder[0],
    );
  });

  it('an unknown meditation id rejects without mounting', async () => {
    const { manager, start } = build();
    await expect(start('nope')).rejects.toThrow('nope');
    expect(manager.loadSession).not.toHaveBeenCalled();
    expect(MeditationPlayer.mount).not.toHaveBeenCalled();
    expect(MeditationPlayer.open).not.toHaveBeenCalled();
  });

  it('a meditation with no audio rejects without mounting', async () => {
    const { manager, start } = build([{ ...single, audioUrl: undefined }]);
    await expect(start('arriving')).rejects.toThrow(/no audio/);
    expect(manager.loadSession).not.toHaveBeenCalled();
    expect(MeditationPlayer.mount).not.toHaveBeenCalled();
  });

  it('publishes a playable ambient URL and hides a missing one', async () => {
    const withAmbient = build([{ ...single, ambientUrl: 'https://catalog.example/rain.mp3' }]);
    await withAmbient.start('arriving');
    expect(withAmbient.manager.setAmbientUrl).toHaveBeenCalledWith('https://catalog.example/rain.mp3');

    const without = build();
    await without.start('arriving');
    expect(without.manager.setAmbientUrl).toHaveBeenCalledWith(null);
  });

  describe('closing bell', () => {
    it('ends the session with the bell while the switch is on, keeping the session’s length', async () => {
      const { manager, start } = build([single], { findBell: async () => BELL });
      await start('arriving');
      const args = loadedArgs(manager);
      expect(args.chunks.map((c) => c.id).at(-1)).toBe(CLOSING_BELL_CHUNK_ID);
      expect(args.chunks.at(-1)).toMatchObject({ url: BELL.url, durationMs: BELL.durationMs, function: 'closing' });
      expect(args.targetDurationMs).toBe(300_000);
    });

    it('rings no bell when the switch is off', async () => {
      const { manager, start } = build([single], { findBell: async () => null });
      await start('arriving');
      expect(loadedArgs(manager).chunks.map((c) => c.id)).not.toContain(CLOSING_BELL_CHUNK_ID);
    });

    it('rings no bell when the config disables it', async () => {
      const { manager, start } = build([single]);
      await start('arriving');
      expect(loadedArgs(manager).chunks).toHaveLength(1);
    });

    it('a bell lookup that fails never fails the session', async () => {
      const { manager, start } = build([single], {
        findBell: async () => {
          throw new Error('asset');
        },
      });
      await start('arriving');
      expect(loadedArgs(manager).chunks).toHaveLength(1);
    });

    it('a session already in progress keeps the bell it loaded with, whatever the switch says now', async () => {
      const findBell = jest.fn(async () => null);
      const loaded: ChunkSpec[] = [
        { id: 'a', url: 'https://catalog.example/arriving.mp3', durationMs: 300_000, function: 'body' },
        { id: CLOSING_BELL_CHUNK_ID, url: BELL.url, durationMs: BELL.durationMs, function: 'closing' },
      ];
      const { manager, start } = build([single], { findBell, loaded });
      await start('arriving');
      expect(findBell).not.toHaveBeenCalled();
      expect(manager.loadedChunks).toHaveBeenCalledWith('arriving');
      expect(loadedArgs(manager).chunks.at(-1)?.id).toBe(CLOSING_BELL_CHUNK_ID);
    });
  });

  describe('session length', () => {
    it('a chosen length stretches the session to it and is kept on the snapshot', async () => {
      const { manager, start } = build();
      await start('arriving', { sessionMinutes: 20 });
      const args = loadedArgs(manager);
      expect(args.targetDurationMs).toBe(20 * 60_000);
      expect(args.snapshot).toMatchObject({ totalSeconds: 20 * 60, sessionMinutes: 20 });
    });

    it('as recorded (null) plays the recording’s length and keeps no length on the snapshot', async () => {
      const defaultMinutes = jest.fn(async () => 30);
      const { manager, start } = build([single], { defaultMinutes });
      await start('arriving', { sessionMinutes: null });
      const args = loadedArgs(manager);
      expect(args.targetDurationMs).toBe(300_000);
      expect(args.snapshot).not.toHaveProperty('sessionMinutes');
      expect(defaultMinutes).not.toHaveBeenCalled();
    });

    it('with no choice, the default decides, given the recording’s length in minutes', async () => {
      const defaultMinutes = jest.fn(async () => 15);
      const { manager, start } = build([single], { defaultMinutes });
      await start('arriving');
      expect(defaultMinutes).toHaveBeenCalledWith('arriving', 5);
      expect(loadedArgs(manager).targetDurationMs).toBe(15 * 60_000);
    });

    it('a length shorter than the recording never cuts it', async () => {
      const { manager, start } = build();
      await start('arriving', { sessionMinutes: 2 });
      expect(loadedArgs(manager).targetDurationMs).toBe(300_000);
    });
  });
});
