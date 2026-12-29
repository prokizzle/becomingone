// A meditation's page: the length picker opens at the right length, a choice becomes the default,
// and Begin starts the session at the chosen length.
import type { Meditation } from '@prokizzle/meditation-catalog';
import type { PlaybackState } from '@prokizzle/meditation-playback';
import React from 'react';

import MeditationRoute from '../../app/meditation/[id]';
import { allText, getByLabel, getByText, press, queryAllByLabel, render, settle } from '../testing/render.testutil';

const mockBack = jest.fn();
const mockBegin = jest.fn(async (_id: string, _options?: { sessionMinutes?: number | null }) => undefined);
const mockStored = { value: null as number | null };
const mockSave = jest.fn(async (_id: string, minutes: number | null) => {
  mockStored.value = minutes;
});
const mockPlayback = {
  nowPlaying: null as { lessonId: string; sessionMinutes?: number } | null,
  playbackState: 'idle' as PlaybackState,
};

const MEDITATION: Meditation = {
  id: 'arriving',
  title: 'Arriving',
  theme: 'breath',
  hasChunks: false,
  duration: 300,
  audioUrl: 'https://catalog.example/arriving.mp3',
  mantra: 'Breathe.',
};
let mockDetail: unknown = { status: 'ready', data: { meditation: MEDITATION, chunks: [] } };

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'arriving' }),
  useRouter: () => ({ back: () => mockBack() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../data/catalogHooks', () => ({ useMeditationDetail: () => mockDetail }));
jest.mock('../player/beginSession', () => ({
  beginSession: (id: string, options?: { sessionMinutes?: number | null }) => mockBegin(id, options),
}));
jest.mock('../wiring', () => ({
  LISTENER_ID: 'device',
  playbackStore: (select: (s: typeof mockPlayback) => unknown) => select(mockPlayback),
  sessionLengthPreference: {
    load: async () => mockStored.value,
    save: (id: string, minutes: number | null) => mockSave(id, minutes),
  },
  closingBellPreference: { load: async () => true, save: async () => undefined },
}));

async function open() {
  const screen = await render(<MeditationRoute />);
  await settle();
  return screen;
}

function checkedLabel(screen: Awaited<ReturnType<typeof render>>): string | undefined {
  const hosts = screen.root.findAll(
    (n) => (n.props.accessibilityState as { checked?: boolean } | undefined)?.checked === true,
  );
  return hosts[0]?.props.accessibilityLabel as string | undefined;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockStored.value = null;
  mockPlayback.nowPlaying = null;
  mockPlayback.playbackState = 'idle';
  mockDetail = { status: 'ready', data: { meditation: MEDITATION, chunks: [] } };
});

describe('Meditation route', () => {
  it('offers the recording’s own length, then each longer standard length', async () => {
    const screen = await open();
    expect(allText(screen)).toContain('5 min, as recorded');
    expect(allText(screen)).toContain('10 min');
    // A 5 min recording is not offered 5 minutes: it is already that long.
    expect(queryAllByLabel(screen, '5 minutes')).toHaveLength(0);
    expect(checkedLabel(screen)).toBe('As recorded, 5 minutes');
  });

  it('opens at the listener’s saved default and starts at it', async () => {
    mockStored.value = 20;
    const screen = await open();
    expect(checkedLabel(screen)).toBe('20 minutes');
    await press(getByText(screen, 'Begin'));
    expect(mockBegin).toHaveBeenCalledWith('arriving', { sessionMinutes: 20 });
  });

  it('a new choice is saved as the default and starts the session at it', async () => {
    const screen = await open();
    await press(getByLabel(screen, '15 minutes'));
    expect(mockSave).toHaveBeenCalledWith('device', 15);
    expect(checkedLabel(screen)).toBe('15 minutes');
    await press(getByText(screen, 'Begin'));
    expect(mockBegin).toHaveBeenCalledWith('arriving', { sessionMinutes: 15 });
  });

  it('the session in progress shows its own length, locked', async () => {
    mockStored.value = 10;
    mockPlayback.nowPlaying = { lessonId: 'arriving', sessionMinutes: 30 };
    mockPlayback.playbackState = 'playing';
    const screen = await open();
    expect(checkedLabel(screen)).toBe('30 minutes');
    const locked = screen.root.findAll(
      (n) => n.props.accessibilityLabel === '10 minutes' && n.props.accessibilityState != null,
    );
    expect(locked[0]?.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('Back goes back', async () => {
    const screen = await open();
    await press(getByLabel(screen, 'Back'));
    expect(mockBack).toHaveBeenCalled();
  });

  it('while the catalog loads, there is nothing to begin', async () => {
    mockDetail = { status: 'loading' };
    const screen = await open();
    expect(allText(screen)).not.toContain('as recorded');
  });
});
