// The You tab's reflections follow the signed-in account (BOI-33): the route passes the account key
// to useRecentReflections, so a sign-out or account switch never shows the previous account's.
import React from 'react';
import { act } from 'react-test-renderer';

import YouRoute from '../../app/(tabs)/you';
import { render } from '../testing/render.testutil';

let mockAccountKey: string | null = 'uid-a#0';
const mockUseRecentReflections = jest.fn((_limit: number, _accountKey?: string | null) => ({
  status: 'loading' as const,
}));

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../screens/You', () => ({ You: () => null }));
jest.mock('../firebase', () => ({
  useAccountKey: () => mockAccountKey,
  useRecentReflections: (limit: number, accountKey?: string | null) => mockUseRecentReflections(limit, accountKey),
}));

describe('You route (BOI-33)', () => {
  it('subscribes to the signed-in account’s reflections and follows a switch', async () => {
    const screen = await render(<YouRoute />);
    expect(mockUseRecentReflections).toHaveBeenLastCalledWith(5, 'uid-a#0');
    mockAccountKey = 'uid-b#0';
    await act(async () => {
      screen.update(<YouRoute />);
    });
    expect(mockUseRecentReflections).toHaveBeenLastCalledWith(5, 'uid-b#0');
    mockAccountKey = null;
    await act(async () => {
      screen.update(<YouRoute />);
    });
    expect(mockUseRecentReflections).toHaveBeenLastCalledWith(5, null);
  });
});
