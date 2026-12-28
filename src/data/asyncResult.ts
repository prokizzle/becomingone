/**
 * The three states of a catalog read, so a screen can render a skeleton, its data or an error
 * without inventing its own loading flags. The unused fields are typed `undefined`, so a screen
 * can read `result.data` before narrowing and get `undefined` while loading.
 */
export type AsyncResult<T> =
  | { status: 'loading'; data?: undefined; error?: undefined }
  | { status: 'error'; data?: undefined; error: Error }
  | { status: 'ready'; data: T; error?: undefined };

export function loading<T>(): AsyncResult<T> {
  return { status: 'loading' };
}

export function ready<T>(data: T): AsyncResult<T> {
  return { status: 'ready', data };
}

/** Wraps any thrown value as an Error, so `error.message` is always a string. */
export function failed<T>(error: unknown): AsyncResult<T> {
  return { status: 'error', error: error instanceof Error ? error : new Error(String(error)) };
}
