import type { CatalogContent, Chunk, Meditation } from '@prokizzle/meditation-catalog';
import { STANDARD_FLOOR } from '@prokizzle/meditation-catalog';
import { MeditationPlayer } from '@prokizzle/expo-meditation-player';
import type { LoadSessionArgs } from '@prokizzle/meditation-playback';
import { createPlayerDock } from './dock';
import { createStartSession } from './startSession';
import { PLAYER_BAR, PLAYER_FULL } from './viewNames';
import { TAB_BAR_HEIGHT } from '../navigation/tabBar';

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

function fakeManager() {
  return {
    loadSession: jest.fn(async (_args: LoadSessionArgs) => undefined),
    setAmbientUrl: jest.fn(),
  };
}

function build(meditations: Meditation[] = [single]) {
  const content = fakeContent(meditations);
  const manager = fakeManager();
  const start = createStartSession({
    content,
    manager,
    floor: STANDARD_FLOOR,
    dock: createPlayerDock(MeditationPlayer),
    player: MeditationPlayer,
  });
  return { content, manager, start };
}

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
      bottomOffset: TAB_BAR_HEIGHT,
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
});
