import * as Sentry from '@sentry/react-native';

import type { SignInFeedback } from './signInErrors';

/** Sign-in feedback for a route: Sentry with fixed tags, and a native alert. */
export function signInFeedback(alerts: { alert: (title: string, message: string) => void }): SignInFeedback {
  return {
    report: (err, provider) => {
      Sentry.captureException(err, { tags: { area: 'auth', provider } });
    },
    alert: (title, message) => alerts.alert(title, message),
  };
}
