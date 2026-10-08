/**
 * Runs async work one piece at a time, in the order it was queued (BOI-33). Each caller gets its
 * own work's result or failure; a failure never stops the work queued after it.
 */
export type SerialQueue = <T>(work: () => Promise<T>) => Promise<T>;

export function createSerialQueue(): SerialQueue {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const result = tail.then(work);
    // The next piece waits for this one to settle either way.
    tail = result.catch(() => undefined);
    return result;
  };
}
