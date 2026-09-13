/** The slice of a Supabase RealtimeChannel this helper needs, so it is testable without a client. */
export interface SubscribableChannel {
  subscribe(callback: (status: string, err?: Error) => void): unknown;
}

const FAILURE_STATUSES = new Set(['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED']);

/**
 * Starts the channel's subscription and resolves only once the server confirms SUBSCRIBED.
 *
 * `channel.subscribe()` merely begins the asynchronous join. A seed query issued straight after it
 * can run while the join is still in flight, and a row inserted in that window reaches neither the
 * query nor the channel. Awaiting this before seeding closes that gap.
 */
export function subscribeAndWait(channel: SubscribableChannel): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    channel.subscribe((status, err) => {
      if (settled) return;
      if (status === 'SUBSCRIBED') {
        settled = true;
        resolve();
      } else if (FAILURE_STATUSES.has(status)) {
        settled = true;
        reject(err ?? new Error(`Realtime channel ${status}`));
      }
    });
  });
}
