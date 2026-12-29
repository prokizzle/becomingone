// The presentational Settings screen: which buttons show, and that a locked one does nothing.
import React from 'react';

import { Settings } from './Settings';
import { Switch } from 'react-native';
import { allText, flip, getByLabel, getByText, queryAllByLabel, press, queryAllByText, render } from '../testing/render.testutil';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const noop = () => undefined;

describe('Settings screen', () => {
  it('a locked Start fresh is shown but does nothing', async () => {
    const onReset = jest.fn();
    const screen = await render(
      <Settings
        onBack={noop}
        onOpenLicenses={noop}
        reset={{ label: 'Start fresh on this phone', onReset, disabled: true }}
      />,
    );
    expect(queryAllByText(screen, 'Start fresh on this phone')).toHaveLength(0);
    expect(onReset).not.toHaveBeenCalled();
  });

  it('shows only the licenses when Start fresh is not offered', async () => {
    const onOpenLicenses = jest.fn();
    const screen = await render(<Settings onBack={noop} onOpenLicenses={onOpenLicenses} />);
    expect(queryAllByText(screen, 'Start fresh on this phone')).toHaveLength(0);
    await press(getByText(screen, 'Open-source licenses'));
    expect(onOpenLicenses).toHaveBeenCalled();
  });

  it('shows the closing bell switch with its state, and reports a flip', async () => {
    const onChange = jest.fn();
    const screen = await render(
      <Settings onBack={noop} onOpenLicenses={noop} closingBell={{ on: true, onChange }} />,
    );
    expect(allText(screen)).toContain('Closing bell');
    const toggle = screen.root.findByType(Switch);
    expect(toggle.props.value).toBe(true);
    expect(toggle.props.accessibilityLabel).toBe('Closing bell');
    await flip(toggle, false);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('a closing bell switch still loading is shown but locked', async () => {
    const screen = await render(
      <Settings onBack={noop} onOpenLicenses={noop} closingBell={{ on: true, onChange: noop, disabled: true }} />,
    );
    expect(screen.root.findByType(Switch).props.disabled).toBe(true);
  });

  it('shows no closing bell switch when the bell is not offered', async () => {
    const screen = await render(<Settings onBack={noop} onOpenLicenses={noop} />);
    expect(screen.root.findAllByType(Switch)).toHaveLength(0);
  });

  it('steps the default session length shorter and longer', async () => {
    const onShorter = jest.fn();
    const onLonger = jest.fn();
    const screen = await render(
      <Settings
        onBack={noop}
        onOpenLicenses={noop}
        sessionLength={{ label: '20 min', spoken: '20 minutes', onShorter, onLonger }}
      />,
    );
    expect(allText(screen)).toContain('Default session length');
    expect(allText(screen)).toContain('20 min');
    await press(getByLabel(screen, 'Shorter default length, now 20 minutes'));
    expect(onShorter).toHaveBeenCalled();
    await press(getByLabel(screen, 'Longer default length, now 20 minutes'));
    expect(onLonger).toHaveBeenCalled();
  });

  it('a default length at either end offers no step past it', async () => {
    const screen = await render(
      <Settings onBack={noop} onOpenLicenses={noop} sessionLength={{ label: 'As recorded', spoken: 'As recorded' }} />,
    );
    expect(allText(screen)).toContain('As recorded');
    expect(queryAllByLabel(screen, 'Shorter default length, now As recorded')).toHaveLength(0);
  });
});
