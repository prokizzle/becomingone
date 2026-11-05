import type { DeletionBlockedReason, DeletionResult } from './deletion';

/**
 * "Delete my data" copy for an anonymous-only app (SAT-139). Pure. Nick approves every string here
 * before it ships. The account is anonymous and used by this app alone, so the confirmation names
 * only this app; an app that keeps everything on the phone (Shanks since goodparts-dfkb) has no
 * account to name, and the confirmation says only what leaves the phone.
 */
export interface DeletionCopyOptions {
  /** This app's name, as its users see it. */
  appName: string;
  /** What leaves this phone, e.g. "your reflections, session history and daily reminder". */
  deviceData: string;
  /** Where the data lives: 'account' (the default) names the anonymous account too; 'device' names the phone alone. */
  storage?: 'account' | 'device';
}

export function deletionCopy({ appName, deviceData, storage = 'account' }: DeletionCopyOptions) {
  const blocked: Record<DeletionBlockedReason, string> = {
    'no-session': 'We couldn’t connect, so nothing was deleted. Check your connection and try again.',
    'account-changed': 'Your account changed while this was open, so nothing was deleted. Please try again.',
  };
  return {
    button: 'Delete my data',
    confirmTitle: 'Delete your data?',
    confirmMessage:
      storage === 'device'
        ? `This removes ${deviceData} from this phone. The app then starts fresh, as on the day you installed it. This can’t be undone.`
        : `This deletes your ${appName} account and everything saved to it, and removes ${deviceData} from this phone. The app then starts fresh, as on the day you installed it. This can’t be undone.`,
    confirmAction: 'Delete',
    done(result: DeletionResult): { title: string; message?: string } {
      const title = 'Your data is deleted';
      const notes = [
        ...(result.deviceCleared ? [] : ['Some data on this phone couldn’t be removed. Please try again.']),
        ...(result.session === 'stale' ? ['Close the app and open it again to finish starting fresh.'] : []),
      ];
      return notes.length > 0 ? { title, message: notes.join(' ') } : { title };
    },
    blockedTitle: 'Nothing was deleted',
    blocked: (reason: DeletionBlockedReason) => blocked[reason],
    failedTitle: 'Couldn’t delete',
    failedMessage: 'Something went wrong while deleting. Check your connection and try again.',
  };
}

export type DeletionCopy = ReturnType<typeof deletionCopy>;
