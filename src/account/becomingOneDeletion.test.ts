import { ONBOARDING_COMPLETE_KEY } from '../state/onboardingGate';
import { BECOMINGONE_LOG_PREFIX } from '../practiceLog/becomingOneLog';
import { BECOMINGONE_DELETION_COPY, WIPED_ON_PHONE, clearBecomingOneDevice } from './becomingOneDeletion';

jest.mock('../practiceLog/becomingOneLog', () => ({ BECOMINGONE_LOG_PREFIX: 'becomingone-log-v1:' }));

describe("BecomingOne's Delete my data (BOI-42)", () => {
  it('names the account and everything that leaves the phone', () => {
    expect(BECOMINGONE_DELETION_COPY.button).toBe('Delete my data');
    expect(BECOMINGONE_DELETION_COPY.confirmMessage).toBe(
      'This deletes your BecomingOne account and everything saved to it, and removes your reflections, session history and where you stopped in a meditation from this phone. The app then starts fresh, as on the day you installed it. This can’t be undone.',
    );
    for (const { said } of WIPED_ON_PHONE) expect(BECOMINGONE_DELETION_COPY.confirmMessage).toContain(said);
  });

  it('the list covers the device log and the playback resume positions', () => {
    const sources = WIPED_ON_PHONE.map((w) => w.source);
    expect(sources.filter((s) => s.startsWith(BECOMINGONE_LOG_PREFIX))).toHaveLength(2);
    expect(sources).toContain('playback:lastProgressByLesson');
  });

  it('clears the practice log and the onboarding flag, so the app starts at onboarding', async () => {
    const clearLog = jest.fn(async () => undefined);
    const removeItem = jest.fn(async (_key: string) => undefined);
    await clearBecomingOneDevice({ clearLog, removeItem });
    expect(clearLog).toHaveBeenCalledTimes(1);
    expect(removeItem).toHaveBeenCalledWith(ONBOARDING_COMPLETE_KEY);
  });

  it('tries both steps, then passes on the first failure', async () => {
    const removeItem = jest.fn(async (_key: string) => undefined);
    await expect(
      clearBecomingOneDevice({
        clearLog: async () => {
          throw new Error('storage');
        },
        removeItem,
      }),
    ).rejects.toThrow('storage');
    expect(removeItem).toHaveBeenCalled();
  });
});
