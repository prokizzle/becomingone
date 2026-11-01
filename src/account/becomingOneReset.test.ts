import { ONBOARDING_COMPLETE_KEY } from '../state/onboardingGate';
import { WIPED_ON_PHONE } from './becomingOneDeletion';
import { BECOMINGONE_RESET_COPY, confirmReset, resetBecomingOneDevice } from './becomingOneReset';

jest.mock('../practiceLog/becomingOneLog', () => ({ BECOMINGONE_LOG_PREFIX: 'becomingone-log-v1:' }));

describe("BecomingOne's Start fresh on this phone (goodparts-emf)", () => {
  it('says what leaves the phone and that the account stays (copy approved 2026-11-01)', () => {
    expect(BECOMINGONE_RESET_COPY.button).toBe('Start fresh on this phone');
    expect(BECOMINGONE_RESET_COPY.confirmTitle).toBe('Start fresh?');
    expect(BECOMINGONE_RESET_COPY.confirmMessage).toBe(
      'This removes your reflections, session history and where you stopped in a meditation from this phone and shows the welcome screens again. Your account is kept. This can’t be undone.',
    );
    expect(BECOMINGONE_RESET_COPY.confirmAction).toBe('Start fresh');
    for (const { said } of WIPED_ON_PHONE) expect(BECOMINGONE_RESET_COPY.confirmMessage).toContain(said);
  });

  it('clears the practice log, the onboarding flag and the playback positions, and touches no account', async () => {
    const clearLog = jest.fn(async () => undefined);
    const removeItem = jest.fn(async (_key: string) => undefined);
    const forgetPlayback = jest.fn(async () => undefined);
    await resetBecomingOneDevice({ clearLog, removeItem, forgetPlayback });
    expect(clearLog).toHaveBeenCalledTimes(1);
    expect(removeItem).toHaveBeenCalledWith(ONBOARDING_COMPLETE_KEY);
    expect(forgetPlayback).toHaveBeenCalledTimes(1);
  });

  it('still forgets playback when the phone clear fails, then throws that failure', async () => {
    const forgetPlayback = jest.fn(async () => undefined);
    await expect(
      resetBecomingOneDevice({
        clearLog: async () => {
          throw new Error('storage');
        },
        removeItem: async () => undefined,
        forgetPlayback,
      }),
    ).rejects.toThrow('storage');
    expect(forgetPlayback).toHaveBeenCalledTimes(1);
  });

  it('confirms, runs, then reports how it ended', async () => {
    const alert = jest.fn();
    const run = jest.fn(async () => undefined);
    const onFinished = jest.fn();
    confirmReset({ alert, copy: BECOMINGONE_RESET_COPY, run, onFinished });
    expect(alert).toHaveBeenCalledWith('Start fresh?', BECOMINGONE_RESET_COPY.confirmMessage, expect.any(Array));
    const buttons = alert.mock.calls[0][2] as { text: string; style?: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Start fresh']);
    expect(buttons[1].style).toBe('destructive');
    buttons[1].onPress?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(run).toHaveBeenCalledTimes(1);
    expect(onFinished).toHaveBeenCalledWith(true);
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('a failed reset says so and reports false', async () => {
    const alert = jest.fn();
    const onFinished = jest.fn();
    confirmReset({
      alert,
      copy: BECOMINGONE_RESET_COPY,
      run: async () => {
        throw new Error('storage');
      },
      onFinished,
    });
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    buttons[1].onPress?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(alert).toHaveBeenLastCalledWith(BECOMINGONE_RESET_COPY.failedTitle, BECOMINGONE_RESET_COPY.failedMessage);
    expect(onFinished).toHaveBeenCalledWith(false);
  });

  it('Cancel runs nothing', () => {
    const alert = jest.fn();
    const run = jest.fn(async () => undefined);
    confirmReset({ alert, copy: BECOMINGONE_RESET_COPY, run });
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    buttons[0].onPress?.();
    expect(run).not.toHaveBeenCalled();
  });
});
