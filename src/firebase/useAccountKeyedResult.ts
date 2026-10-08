import { useState } from 'react';
import { loading, type Async } from './asyncResult';

/** The signed-in uid a subscription follows; null between accounts; undefined when it follows none. */
export type AccountKey = string | null | undefined;

/** A subscription's result, with the account key it was read for. */
export interface KeyedResult<T> {
  key: AccountKey;
  result: Async<T>;
}

/**
 * State for a subscription that follows the signed-in account (BOI-33). Each result is stored with
 * the account key it was read for, and any render whose key differs gets `loading` synchronously.
 * The effect that re-subscribes for a new key runs after that render, so without the key one render
 * would show the previous account's data (its reflections) under the next account.
 *
 * The setter is React's own (stable); store `{ key, result }` with the key the effect subscribed
 * with, never a later one.
 */
export function useAccountKeyedResult<T>(
  accountKey: AccountKey,
): readonly [Async<T>, (next: KeyedResult<T>) => void] {
  const [state, setState] = useState<KeyedResult<T>>(() => ({ key: accountKey, result: loading<T>() }));
  return [state.key === accountKey ? state.result : loading<T>(), setState] as const;
}
