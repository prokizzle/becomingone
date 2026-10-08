import React from 'react';

import type { AccountState } from '../account/accountState';
import { allText, getByLabel, getByText, press, queryAllByLabel, queryAllByText, render } from '../testing/render.testutil';
import { Account } from './Account';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

function props(account: AccountState, overrides: Partial<React.ComponentProps<typeof Account>> = {}) {
  return {
    account,
    busy: false,
    showApple: true,
    retentionNote: null,
    signInPrompt: 'Sign in to keep what you have done here.',
    onApple: jest.fn(),
    onGoogle: jest.fn(),
    onSignOut: jest.fn(),
    onRetry: jest.fn(),
    onClose: jest.fn(),
    ...overrides,
  };
}

describe('Account screen (BOI-33)', () => {
  it('offers Apple and Google to an anonymous account, with no sign-out', async () => {
    const p = props({ kind: 'anonymous' }, { retentionNote: 'Anonymous accounts are deleted after 12 months.' });
    const screen = await render(<Account {...p} />);
    expect(allText(screen)).toContain('Sign in to keep what you have done here.');
    expect(allText(screen)).toContain('Anonymous accounts are deleted after 12 months.');
    await press(getByLabel(screen, 'Continue with Apple'));
    expect(p.onApple).toHaveBeenCalledTimes(1);
    await press(getByText(screen, 'Continue with Google'));
    expect(p.onGoogle).toHaveBeenCalledTimes(1);
    expect(queryAllByText(screen, 'Sign out')).toHaveLength(0);
  });

  it('hides Apple where it is unavailable', async () => {
    const screen = await render(<Account {...props({ kind: 'anonymous' }, { showApple: false })} />);
    expect(queryAllByLabel(screen, 'Continue with Apple')).toHaveLength(0);
    expect(queryAllByText(screen, 'Continue with Google')).toHaveLength(1);
  });

  it('shows the linked provider and a sign-out to a signed-in account, with no sign-in buttons', async () => {
    const p = props({ kind: 'linked', provider: 'apple' });
    const screen = await render(<Account {...p} />);
    expect(allText(screen)).toContain('Signed in with Apple');
    expect(queryAllByLabel(screen, 'Continue with Apple')).toHaveLength(0);
    expect(queryAllByText(screen, 'Continue with Google')).toHaveLength(0);
    await press(getByText(screen, 'Sign out'));
    expect(p.onSignOut).toHaveBeenCalledTimes(1);
  });

  it('names Google too', async () => {
    const screen = await render(<Account {...props({ kind: 'linked', provider: 'google' })} />);
    expect(allText(screen)).toContain('Signed in with Google');
  });

  it('offers a retry and the sign-in buttons when no session could start', async () => {
    const p = props({ kind: 'no-session' });
    const screen = await render(<Account {...p} />);
    expect(allText(screen)).toContain('couldn’t connect');
    expect(allText(screen)).not.toContain('Checking your account…');
    await press(getByText(screen, 'Try again'));
    expect(p.onRetry).toHaveBeenCalledTimes(1);
    await press(getByLabel(screen, 'Continue with Apple'));
    expect(p.onApple).toHaveBeenCalledTimes(1);
    await press(getByText(screen, 'Continue with Google'));
    expect(p.onGoogle).toHaveBeenCalledTimes(1);
    expect(queryAllByText(screen, 'Sign out')).toHaveLength(0);
  });

  it('shows a loading line, and closes', async () => {
    const p = props({ kind: 'loading' }, { busy: true });
    const screen = await render(<Account {...p} />);
    expect(allText(screen)).toContain('Checking your account…');
    expect(allText(screen)).toContain('One moment…');
    await press(getByLabel(screen, 'Close'));
    expect(p.onClose).toHaveBeenCalledTimes(1);
  });
});
