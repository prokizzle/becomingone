import { WIPED_ON_PHONE, clearBecomingOneDevice } from './becomingOneDeletion';
import type { AlertFn } from './deletionDialog';

/**
 * "Start fresh on this phone" (goodparts-emf): the on-phone half of Delete my data, with the
 * account kept. Clears the practice log, the onboarding flag and the playback positions, so the app
 * shows the welcome screens again on a session that still exists. No server call, so it works on
 * either backend. Nick approved every string here on 2026-11-01.
 */

function listed(items: readonly string[]): string {
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

export const BECOMINGONE_RESET_COPY = {
  button: 'Start fresh on this phone',
  confirmTitle: 'Start fresh?',
  confirmMessage: `This removes your ${listed(WIPED_ON_PHONE.map((w) => w.said))} from this phone and shows the welcome screens again. Your account is kept. This can’t be undone.`,
  confirmAction: 'Start fresh',
  failedTitle: 'Couldn’t start fresh',
  failedMessage: 'Something went wrong while clearing this phone. Please try again.',
} as const;

export type ResetCopy = typeof BECOMINGONE_RESET_COPY;

/**
 * Clears the phone (clearBecomingOneDevice) and forgets playback. Playback is forgotten even when
 * the clear fails, so nothing resumes into data that is half gone; the clear's failure is then
 * thrown, and the route says so.
 */
export async function resetBecomingOneDevice(deps: {
  clearLog: () => Promise<void>;
  removeItem: (key: string) => Promise<void>;
  forgetPlayback: () => Promise<void>;
}): Promise<void> {
  try {
    await clearBecomingOneDevice(deps);
  } finally {
    await deps.forgetPlayback();
  }
}

export interface ConfirmResetArgs {
  alert: AlertFn;
  copy: ResetCopy;
  run: () => Promise<void>;
  /** Told how it ended: true when the phone is cleared, false when it failed and the app stays put. */
  onFinished?: (ok: boolean) => void;
}

async function runAndReport({ alert, copy, run, onFinished }: ConfirmResetArgs): Promise<void> {
  try {
    await run();
  } catch {
    alert(copy.failedTitle, copy.failedMessage);
    onFinished?.(false);
    return;
  }
  onFinished?.(true);
}

/** The confirm, then the reset. No done dialog: landing on onboarding is the confirmation. */
export function confirmReset(args: ConfirmResetArgs): void {
  const { copy } = args;
  args.alert(copy.confirmTitle, copy.confirmMessage, [
    { text: 'Cancel', style: 'cancel' },
    { text: copy.confirmAction, style: 'destructive', onPress: () => void runAndReport(args) },
  ]);
}
