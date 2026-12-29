// A meditation's page before it starts: what it is, the length to play it at, and Begin.
import type { SessionLengthOption } from '@prokizzle/meditation-playback';
import React from 'react';
import { ScrollView } from 'react-native';
import { MINI_PLAYER_BAND } from '../theme/primitives';

import { allText, getByLabel, getByText, press, queryAllByLabel, queryAllByText, render } from '../testing/render.testutil';
import { MeditationDetail } from './MeditationDetail';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const noop = () => undefined;

/** The accessibility state the native control carries for `label`. */
function stateOf(screen: Awaited<ReturnType<typeof render>>, label: string) {
  const host = screen.root.findAll((n) => n.props.accessibilityLabel === label && n.props.accessibilityState != null);
  return host[0]?.props.accessibilityState;
}
const MEDITATION = { title: 'Arriving', eyebrow: 'Breath', durationLabel: '5 min', mantra: 'Breathe.', coverKind: 'breath' };
const OPTIONS: SessionLengthOption[] = [
  { minutes: null, label: '5 min, as recorded', accessibilityLabel: 'As recorded, 5 minutes' },
  { minutes: 10, label: '10 min', accessibilityLabel: '10 minutes' },
  { minutes: 20, label: '20 min', accessibilityLabel: '20 minutes' },
];

describe('MeditationDetail screen', () => {
  it('shows the meditation and starts it from Begin', async () => {
    const onBegin = jest.fn();
    const screen = await render(<MeditationDetail meditation={MEDITATION} onBack={noop} onBegin={onBegin} />);
    expect(allText(screen)).toContain('Arriving');
    expect(allText(screen)).toContain('Breathe.');
    await press(getByText(screen, 'Begin'));
    expect(onBegin).toHaveBeenCalled();
  });

  it('marks the chosen length and reports a new choice', async () => {
    const onSelect = jest.fn();
    const screen = await render(
      <MeditationDetail
        meditation={MEDITATION}
        lengths={{ options: OPTIONS, selected: 10, onSelect }}
        onBack={noop}
        onBegin={noop}
      />,
    );
    expect(stateOf(screen, '10 minutes')).toMatchObject({ checked: true });
    expect(stateOf(screen, '20 minutes')).toMatchObject({ checked: false });
    await press(getByLabel(screen, '20 minutes'));
    expect(onSelect).toHaveBeenCalledWith(20);
    await press(getByLabel(screen, 'As recorded, 5 minutes'));
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it('a locked picker shows the length but takes no choice', async () => {
    const screen = await render(
      <MeditationDetail
        meditation={MEDITATION}
        lengths={{ options: OPTIONS, selected: null, onSelect: noop, disabled: true }}
        onBack={noop}
        onBegin={noop}
      />,
    );
    expect(stateOf(screen, '10 minutes')).toMatchObject({ disabled: true });
  });

  it('offers no picker with only the recording’s own length', async () => {
    const screen = await render(
      <MeditationDetail
        meditation={MEDITATION}
        lengths={{ options: OPTIONS.slice(0, 1), selected: null, onSelect: noop }}
        onBack={noop}
        onBegin={noop}
      />,
    );
    expect(queryAllByLabel(screen, 'As recorded, 5 minutes')).toHaveLength(0);
  });

  it('while the meditation loads, Begin is locked and Back works', async () => {
    const onBack = jest.fn();
    const screen = await render(<MeditationDetail onBack={onBack} />);
    // A locked Begin has no handler: it shows, but nothing presses it.
    expect(allText(screen)).toContain('Begin');
    expect(queryAllByText(screen, 'Begin')).toHaveLength(0);
    await press(getByLabel(screen, 'Back'));
    expect(onBack).toHaveBeenCalled();
  });

  it('keeps room under Begin for the mini player while it shows', async () => {
    const padOf = async (miniPlayerVisible: boolean) => {
      const screen = await render(
        <MeditationDetail meditation={MEDITATION} onBack={noop} onBegin={noop} miniPlayerVisible={miniPlayerVisible} />,
      );
      const scroll = screen.root.findByType(ScrollView);
      return (scroll.props.contentContainerStyle as { paddingBottom: number }).paddingBottom;
    };
    expect((await padOf(true)) - (await padOf(false))).toBe(MINI_PLAYER_BAND);
  });
});
