// The You tab opens Settings.
import React from 'react';

import YouRoute from '../../app/(tabs)/you';
import { render } from '../testing/render.testutil';

const mockPush = jest.fn();
const mockYou = jest.fn((_props: { onOpenSettings?: () => void }) => null);

jest.mock('expo-router', () => ({ router: { push: (href: string) => mockPush(href) } }));
jest.mock('../screens/You', () => ({ You: (props: { onOpenSettings?: () => void }) => mockYou(props) }));

describe('You route', () => {
  it('opens Settings from the screen', async () => {
    await render(<YouRoute />);
    mockYou.mock.lastCall?.[0].onOpenSettings?.();
    expect(mockPush).toHaveBeenCalledWith('/settings');
  });
});
