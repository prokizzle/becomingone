import { DeletionBlockedError, type DeletionResult } from './deletion';
import type { DeletionCopy } from './deletionCopy';

/**
 * The "Delete my data" dialogs (SAT-139): confirm, run, then say what happened. Alert is injected,
 * so this runs under jest.
 */

export type AlertButton = { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void };
export type AlertFn = (title: string, message?: string, buttons?: AlertButton[]) => void;

export interface ConfirmDeletionArgs {
  alert: AlertFn;
  copy: DeletionCopy;
  run: () => Promise<DeletionResult>;
  /** Told how it ended: the result, or null when it failed and nothing changed. */
  onFinished?: (result: DeletionResult | null) => void;
}

async function runAndReport({ alert, copy, run, onFinished }: ConfirmDeletionArgs): Promise<void> {
  let result: DeletionResult;
  try {
    result = await run();
  } catch (err) {
    if (err instanceof DeletionBlockedError) alert(copy.blockedTitle, copy.blocked(err.reason));
    else alert(copy.failedTitle, copy.failedMessage);
    onFinished?.(null);
    return;
  }
  const done = copy.done(result);
  alert(done.title, done.message);
  onFinished?.(result);
}

export function confirmDeletion(args: ConfirmDeletionArgs): void {
  const { copy } = args;
  args.alert(copy.confirmTitle, copy.confirmMessage, [
    { text: 'Cancel', style: 'cancel' },
    { text: copy.confirmAction, style: 'destructive', onPress: () => void runAndReport(args) },
  ]);
}
