import React from 'react';

import { allText, getByText, press, render, queryAllByText } from '../../testing/render.testutil';
import { Ready } from './Ready';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// The screen reads only the flag; the real module builds a Supabase client on native storage.
jest.mock('../../supabase/config', () => ({ USE_SUPABASE: false }));

function props() {
  return { onBegin: jest.fn(), onBack: jest.fn() };
}

describe('onboarding ready screen (BOI-42)', () => {
  it('offers one Begin and no sign-in', async () => {
    const p = props();
    const screen = await render(<Ready {...p} />);
    expect(allText(screen)).toContain('There’s nothing to sign up for. Your reflections and progress stay on this phone.');
    await press(getByText(screen, 'Begin'));
    expect(p.onBegin).toHaveBeenCalledTimes(1);
    expect(queryAllByText(screen, 'Continue with Google')).toHaveLength(0);
    expect(allText(screen)).not.toMatch(/Apple|Google|sign in|explore first/i);
  });
});

describe('onboarding ready screen terms line (BOI-39)', () => {
  // Nick approved this wording verbatim on 2026-10-11. The published policy says using the app is
  // not consent, so the line agrees to the Terms only and points at the Privacy Policy.
  it('agrees to the Terms only and says what the Privacy Policy is for', async () => {
    const screen = await render(<Ready {...props()} />);
    expect(allText(screen)).toContain(
      'By continuing you agree to our Terms. Our Privacy Policy explains how we use your data.',
    );
  });

  it('never asks the person to agree to the Privacy Policy', async () => {
    const screen = await render(<Ready {...props()} />);
    expect(allText(screen)).not.toMatch(/agree to our Terms & Privacy Policy/);
  });
});
