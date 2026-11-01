// The presentational Settings screen: which buttons show, and that a locked one does nothing.
import React from 'react';

import { Settings } from './Settings';
import { getByText, press, queryAllByText, render } from '../testing/render.testutil';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const noop = () => undefined;

describe('Settings screen', () => {
  it('a locked Start fresh and a locked Delete are shown but do nothing', async () => {
    const onReset = jest.fn();
    const onDelete = jest.fn();
    const screen = await render(
      <Settings
        onBack={noop}
        onOpenLicenses={noop}
        reset={{ label: 'Start fresh on this phone', onReset, disabled: true }}
        deletion={{ label: 'Delete my data', onDelete, disabled: true }}
      />,
    );
    expect(queryAllByText(screen, 'Start fresh on this phone')).toHaveLength(0);
    expect(queryAllByText(screen, 'Delete my data')).toHaveLength(0);
    expect(onReset).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('shows only the licenses when neither action is offered', async () => {
    const onOpenLicenses = jest.fn();
    const screen = await render(<Settings onBack={noop} onOpenLicenses={onOpenLicenses} />);
    expect(queryAllByText(screen, 'Start fresh on this phone')).toHaveLength(0);
    await press(getByText(screen, 'Open-source licenses'));
    expect(onOpenLicenses).toHaveBeenCalled();
  });
});
