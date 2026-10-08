/**
 * A counter for "the signed-in account's history changed under the lists" (BOI-33). A merge claim
 * moves rows into the live account by UPDATE after that account's lists have seeded, and the
 * realtime channels hear INSERTs only, so the merged history would stay hidden until a relaunch.
 * accountLink.ts bumps this when a merge lands; useAccountKey folds it into the key the lists
 * subscribe with, so they re-seed. Module state: one account per process.
 */

type Listener = () => void;

let version = 0;
const listeners = new Set<Listener>();

export function getAccountDataVersion(): number {
  return version;
}

export function bumpAccountDataVersion(): void {
  version += 1;
  for (const listener of [...listeners]) listener();
}

export function subscribeAccountDataVersion(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
