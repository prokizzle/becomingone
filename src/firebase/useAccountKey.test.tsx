// useAccountKey and the root played-set provider (BOI-33): the account-scoped lists are keyed to the
// signed-in uid and the merge version, and BecomingOne's root provider passes that key down.
import React from 'react';
import { Text } from 'react-native';
import { act } from 'react-test-renderer';

import { bumpAccountDataVersion, getAccountDataVersion } from '../account/accountDataVersion';
import { allText, render } from '../testing/render.testutil';
import type * as Provider from './AccountPlayedLessonIdsProvider';
import type * as Key from './useAccountKey';

let mockUser: { uid: string } | null = { uid: 'uid-a' };
const mockUsePlayedLessonIds = jest.fn((_accountKey?: string | null) => ({ status: 'loading' as const }));

jest.mock('./auth', () => ({ useAuthUser: () => mockUser }));
jest.mock('./usePlayedLessonIds', () => ({
  usePlayedLessonIds: (accountKey?: string | null) => mockUsePlayedLessonIds(accountKey),
}));

const { useAccountKey } = jest.requireActual<typeof Key>('./useAccountKey');
const { AccountPlayedLessonIdsProvider } = jest.requireActual<typeof Provider>('./AccountPlayedLessonIdsProvider');

function Probe() {
  return <Text>{useAccountKey() ?? 'none'}</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { uid: 'uid-a' };
});

describe('useAccountKey (BOI-33)', () => {
  it('follows the uid and the merge version, and is null between accounts', async () => {
    const version = getAccountDataVersion();
    const screen = await render(<Probe />);
    expect(allText(screen)).toBe(`uid-a#${version}`);
    await act(async () => {
      bumpAccountDataVersion();
    });
    expect(allText(screen)).toBe(`uid-a#${version + 1}`);
    mockUser = { uid: 'uid-b' };
    await act(async () => {
      screen.update(<Probe />);
    });
    expect(allText(screen)).toBe(`uid-b#${version + 1}`);
    mockUser = null;
    await act(async () => {
      screen.update(<Probe />);
    });
    expect(allText(screen)).toBe('none');
  });
});

describe('AccountPlayedLessonIdsProvider (BOI-33)', () => {
  it('keys the played set to the signed-in account', async () => {
    const version = getAccountDataVersion();
    const screen = await render(
      <AccountPlayedLessonIdsProvider>
        <Text>child</Text>
      </AccountPlayedLessonIdsProvider>,
    );
    expect(allText(screen)).toBe('child');
    expect(mockUsePlayedLessonIds).toHaveBeenLastCalledWith(`uid-a#${version}`);
    mockUser = { uid: 'uid-b' };
    await act(async () => {
      screen.update(
        <AccountPlayedLessonIdsProvider>
          <Text>child</Text>
        </AccountPlayedLessonIdsProvider>,
      );
    });
    expect(mockUsePlayedLessonIds).toHaveBeenLastCalledWith(`uid-b#${version}`);
  });
});
