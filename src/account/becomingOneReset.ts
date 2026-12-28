import { BECOMINGONE_LOG_PREFIX } from '../practiceLog/becomingOneLog';

/**
 * "Start fresh on this phone": clears the practice log and the playback positions. There are no
 * accounts and no server, so this is everything the app keeps about the listener.
 */

/** What Start fresh removes, by storage source, in the words the confirm uses. */
export const WIPED_ON_PHONE = [
  { source: `${BECOMINGONE_LOG_PREFIX}session:`, said: 'session history' },
  { source: 'playback:lastProgressByLesson', said: 'where you stopped in a meditation' },
] as const;

function listed(items: readonly string[]): string {
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

export const BECOMINGONE_RESET_COPY = {
  button: 'Start fresh on this phone',
  confirmTitle: 'Start fresh?',
  confirmMessage: `This removes your ${listed(WIPED_ON_PHONE.map((w) => w.said))} from this phone. This can’t be undone.`,
  confirmAction: 'Start fresh',
  failedTitle: 'Couldn’t start fresh',
  failedMessage: 'Something went wrong while clearing this phone. Please try again.',
} as const;

export type ResetCopy = typeof BECOMINGONE_RESET_COPY;

export type AlertButton = { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void };
export type AlertFn = (title: string, message?: string, buttons?: AlertButton[]) => void;

/**
 * Clears the practice log and forgets playback. Playback is forgotten even when the clear fails, so
 * nothing resumes into data that is half gone; the clear's failure is then thrown, and the route
 * says so.
 */
export async function resetBecomingOneDevice(deps: {
  clearLog: () => Promise<void>;
  forgetPlayback: () => Promise<void>;
}): Promise<void> {
  try {
    await deps.clearLog();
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

/** The confirm, then the reset. No done dialog: landing on Today is the confirmation. */
export function confirmReset(args: ConfirmResetArgs): void {
  const { copy } = args;
  args.alert(copy.confirmTitle, copy.confirmMessage, [
    { text: 'Cancel', style: 'cancel' },
    { text: copy.confirmAction, style: 'destructive', onPress: () => void runAndReport(args) },
  ]);
}
