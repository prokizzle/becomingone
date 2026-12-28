// The native player's two roots render from the playback store and drive the manager.
import { MeditationPlayer } from '@prokizzle/expo-meditation-player';
import React from 'react';

import { allText, getByLabel, getByText, press, render } from '../testing/render.testutil';
import { FullPlayer } from './FullPlayer';
import { MiniPlayerBar } from './MiniPlayerBar';

const mockState = {
  hasHydrated: true,
  nowPlaying: { lessonId: 'l1', title: 'Arriving', meta: 'A guide · Breath', coverKey: 'not-a-cover', totalSeconds: 300, clientSessionId: 'c1' },
  playbackState: 'idle',
  isPlaying: false,
  progress: 0.2,
  lastProgress: 0.2,
  lastProgressByLesson: { l1: 0.2 },
  ambientAvailable: false,
  ambientOn: false,
};
const mockManager = {
  currentLesson: null as string | null,
  stop: jest.fn(async () => undefined),
  toggle: jest.fn(async () => undefined),
  seek: jest.fn(),
  ambientToggle: jest.fn(async () => undefined),
};
const mockBeginSession = jest.fn(async (_id: string) => undefined);

jest.mock('../wiring', () => ({
  playbackStore: (select: (s: unknown) => unknown) => select(mockState),
  // A getter: the factory runs before this file's constants are initialised.
  get playbackManager() {
    return mockManager;
  },
}));
jest.mock('./beginSession', () => ({ beginSession: (id: string) => mockBeginSession(id) }));
jest.mock('../data/catalogHooks', () => ({
  useMeditationDetail: () => ({
    status: 'ready',
    data: { meditation: { id: 'l1', title: 'Arriving', theme: 'breath', hasChunks: false, duration: 300, mantra: 'Breathe.' }, chunks: [] },
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('MiniPlayerBar', () => {
  it('shows the saved session, and after relaunch its play button loads it', async () => {
    const screen = await render(<MiniPlayerBar />);
    expect(allText(screen)).toContain('Arriving');
    await press(getByLabel(screen, 'Play'));
    expect(mockBeginSession).toHaveBeenCalledWith('l1');
  });

  it('opens the full player when tapped', async () => {
    const screen = await render(<MiniPlayerBar />);
    const [bar] = screen.root.findAll(
      (node) => typeof node.props.accessibilityLabel === 'string' && node.props.accessibilityLabel.startsWith('Now playing: Arriving') && typeof node.props.onPress === 'function',
    );
    await press(bar);
    expect(MeditationPlayer.open).toHaveBeenCalled();
  });
});

describe('FullPlayer', () => {
  it('shows the session with its mantra from the catalog', async () => {
    const screen = await render(<FullPlayer />);
    const text = allText(screen);
    expect(text).toContain('Arriving');
    expect(text).toContain('Breathe.');
  });

  it('End session stops playback and dismisses the native player', async () => {
    const screen = await render(<FullPlayer />);
    await press(getByText(screen, 'End session'));
    expect(mockManager.stop).toHaveBeenCalledTimes(1);
    expect(MeditationPlayer.dismiss).toHaveBeenCalledTimes(1);
  });
});
