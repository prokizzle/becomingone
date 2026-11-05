import { deletionCopy } from './deletionCopy';

const copy = deletionCopy({
  appName: 'Shanks Awareness Training',
  deviceData: 'your reflections, session history and daily reminder',
});

describe('deletion copy (SAT-139)', () => {
  it('names this app and what leaves the phone', () => {
    expect(copy.button).toBe('Delete my data');
    expect(copy.confirmTitle).toBe('Delete your data?');
    expect(copy.confirmMessage).toBe(
      'This deletes your Shanks Awareness Training account and everything saved to it, and removes your reflections, session history and daily reminder from this phone. The app then starts fresh, as on the day you installed it. This can’t be undone.',
    );
    expect(copy.confirmAction).toBe('Delete');
  });

  it('names only the phone for an app that keeps everything there (goodparts-dfkb)', () => {
    const onPhone = deletionCopy({ appName: 'Shanks Awareness Training', deviceData: 'your reflections and daily reminder', storage: 'device' });
    expect(onPhone.confirmMessage).toBe(
      'This removes your reflections and daily reminder from this phone. The app then starts fresh, as on the day you installed it. This can’t be undone.',
    );
    expect(onPhone.confirmMessage).not.toMatch(/account/);
    expect(onPhone.button).toBe('Delete my data');
  });

  it('says it is done, and when this phone still holds some data', () => {
    expect(copy.done({ deviceCleared: true, session: 'anonymous' })).toEqual({ title: 'Your data is deleted' });
    expect(copy.done({ deviceCleared: false, session: 'signed-out' })).toEqual({
      title: 'Your data is deleted',
      message: 'Some data on this phone couldn’t be removed. Please try again.',
    });
  });

  it('asks to reopen the app when the deleted account\'s session could not be cleared', () => {
    expect(copy.done({ deviceCleared: true, session: 'stale' })).toEqual({
      title: 'Your data is deleted',
      message: 'Close the app and open it again to finish starting fresh.',
    });
    expect(copy.done({ deviceCleared: false, session: 'stale' }).message).toBe(
      'Some data on this phone couldn’t be removed. Please try again. Close the app and open it again to finish starting fresh.',
    );
  });

  it('every blocked reason says nothing was deleted', () => {
    for (const reason of ['no-session', 'account-changed'] as const) {
      expect(copy.blocked(reason)).toContain('nothing was deleted');
    }
    expect(copy.blockedTitle).toBe('Nothing was deleted');
  });

  it('never mentions signing in, Apple, or recovery wording', () => {
    const all = [copy.button, copy.confirmTitle, copy.confirmMessage, copy.failedTitle, copy.failedMessage].join(' ');
    expect(all).not.toMatch(/apple|sign in|signing in|recover|relapse|sobri|sober|addict/i);
  });
});
