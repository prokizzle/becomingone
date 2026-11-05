import * as Sentry from '@sentry/react-native';

/**
 * How a Delete my data step that failed is reported (SAT-139): the event name as a tag, never the
 * account id or any content. Shared so that an app whose only Sentry import is its own init
 * (Shanks, goodparts-qn8) can report through the scrubbed wiring without a second SDK import.
 */
export function reportDeletionFailure(event: string, error: unknown): void {
  Sentry.captureException(error, { tags: { area: 'deletion', event } });
}
