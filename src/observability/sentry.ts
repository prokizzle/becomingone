/**
 * What `Sentry.init` in app/_layout.tsx reads (BOI-25, port of GoodParts' GOO-865 wiring).
 *
 * Every event, transaction and breadcrumb the JS SDK sends passes through the content scrubber in
 * ./sentryScrub.ts. Native crashes are sent by the native SDK and never pass through here; the
 * Sentry project's server-side scrubbers cover those. Session replay is refused outright.
 *
 * Shanks Awareness runs this code's capture sites (playback, auth, session recording) and inits
 * Sentry with this module, to its own project (apps/shanks-awareness/src/sentry.ts, goodparts-qn8);
 * apps/shanks-awareness/src/sentryWiring.test.ts holds it to that. A change here changes what
 * Shanks sends, which shanks-web's privacy policy describes.
 */
import * as Sentry from '@sentry/react-native';
import type { Breadcrumb, BreadcrumbHint, Event, Integration } from '@sentry/core';
import { scrubBreadcrumbSafely, scrubEventSafely } from './sentryScrub';

/**
 * Query parameters filtered from breadcrumb URLs. Signed audio and storage URLs carry their access
 * in the query: Firebase and Supabase as `token`, Google Cloud Storage as `X-Goog-Signature` and
 * `X-Goog-Credential`.
 */
const SENSITIVE_QUERY_KEYS: ReadonlySet<string> = new Set([
  'token',
  'access_token',
  'refresh_token',
  'api_key',
  'apikey',
  'key',
  'password',
  'secret',
  'email',
  'auth',
  'authorization',
  'signature',
  'x-goog-signature',
  'x-goog-credential',
]);

/** A URL with every sensitive query value replaced; a string that is not a URL comes back as is. */
export function sanitizeBreadcrumbUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const sensitive = [...parsed.searchParams.keys()].filter((key) =>
      SENSITIVE_QUERY_KEYS.has(key.toLowerCase()),
    );
    if (sensitive.length === 0) return url;
    for (const key of sensitive) parsed.searchParams.set(key, '[filtered]');
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * Drop console breadcrumbs from release builds (a library's console line can quote anything it was
 * handed) and sanitize the URL of an HTTP breadcrumb.
 */
export function filterAppBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  if (breadcrumb.category === 'console' && !__DEV__) return null;

  const url = breadcrumb.data?.url;
  if (typeof url === 'string' && (breadcrumb.category === 'xhr' || breadcrumb.type === 'http')) {
    return { ...breadcrumb, data: { ...breadcrumb.data, url: sanitizeBreadcrumbUrl(url) } };
  }

  return breadcrumb;
}

/**
 * The app filter, then the content scrubber. The SDK does not catch a throw from this hook, so the
 * scrub cannot throw: a breadcrumb it cannot scrub is dropped.
 */
export function beforeBreadcrumb(breadcrumb: Breadcrumb, _hint?: BreadcrumbHint): Breadcrumb | null {
  const kept = filterAppBreadcrumb(breadcrumb);
  return kept && scrubBreadcrumbSafely(kept);
}

/**
 * `beforeSend`. Never throws: an event that cannot be scrubbed is cut down to its type and stack
 * rather than sent as it is or lost.
 */
export function beforeSendEvent<E extends Event>(event: E): E | null {
  return withoutUser(scrubEventSafely(event));
}

/** `beforeSendTransaction`. Transactions skip `beforeSend`, so they need their own scrub. */
export function beforeSendTransactionEvent<E extends Event>(event: E): E | null {
  return withoutUser(scrubEventSafely(event));
}

/**
 * No JS event leaves with a `user` (GOO-1016). Every app shares one sign-in, so an account id on
 * Sentry events would let one person's reports be joined across apps. BecomingOne never sets a
 * Sentry user (sentryPrivacyContract.test.ts holds that); this drops any user that reaches an
 * event some other way, the whole object, so neither an id nor an email or IP address goes.
 * App-only, like the breadcrumb filter above, so the shared scrubber copies stay identical.
 *
 * What this cannot reach: the native SDKs enrich and send their own reports without passing
 * through beforeSend. Native crash reports carry Sentry's per-install installation id as the user
 * id when no user is set (always, here), and release-health sessions carry it as `did`. That id
 * is random and made by Sentry for this app on this device, never the account id, but every
 * account on the device shares it. A JS event can also gain it during native enrichment, after
 * this runs. decisions/015-sentry-observability.md and the privacy copy list exactly these.
 */
function withoutUser<E extends Event>(event: E | null): E | null {
  if (event === null || event.user === undefined) return event;
  const { user: _dropped, ...rest } = event;
  return rest as E;
}

/**
 * Default integrations replaced or refused. `Breadcrumbs` is re-added below without console
 * capture in release builds. `MobileReplay` is refused: the SDK adds it whenever either replay
 * rate is a number, 0 included, so zero rates alone do not keep it out. A replay of this app is a
 * recording of someone writing a reflection, masked or not.
 */
const REMOVED_DEFAULT_INTEGRATIONS: ReadonlySet<string> = new Set(['Breadcrumbs', 'MobileReplay']);

export function buildSentryIntegrations(defaults: Integration[]): Integration[] {
  const kept = defaults.filter((integration) => !REMOVED_DEFAULT_INTEGRATIONS.has(integration.name));
  return [...kept, Sentry.breadcrumbsIntegration({ console: __DEV__, xhr: true, sentry: true })];
}

/**
 * Sampling. Replay was on for every session with an error (`replaysOnErrorSampleRate: 1` under
 * `_experiments`, which the SDK honours) and traces were sampled at 1.0. Replay is now off in both
 * modes; 5% of traces still shows performance trends, and a trace carries route names and URLs,
 * never content. Profiling was never on here and stays off: there is no `profilesSampleRate` at
 * all, because the SDK adds its Hermes profiler whenever that rate is a number, 0 included.
 */
export const SENTRY_SAMPLE_RATES = {
  tracesSampleRate: 0.05,
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
} as const;
