# Decision: Sentry Error Reporting with Redacted Telemetry

## Context

Most playback failures happen on a device during a real session: a chunk URL that will not
resolve, a `prepare()` that rejects, a reflection save that fails after the sheet has
already closed. Reflections are private journal text, and chunk URLs can carry signed
download tokens.

## Decision

`@sentry/react-native` reports errors and breadcrumbs from release builds, and every
report is stripped of tokens and private text before it leaves the device.

- `app/_layout.tsx` initialises Sentry with `enabled: !__DEV__` and the sample rates in
  `src/observability/sentry.ts` (`SENTRY_SAMPLE_RATES`: traces 5%, profiling off, session replay
  and replay on error both 0), wraps the root in `Sentry.wrap` and `Sentry.TouchEventBoundary`,
  and sends no event of its own at startup (the one-shot `app-launch` check was removed in BOI-36;
  Sentry's default session tracking still sends a session record per launch). No screenshot, view hierarchy or default PII is
  attached, and `buildSentryIntegrations` filters the SDK's `MobileReplay` integration out of the
  defaults (BOI-25; replay on error had been at 1 under `_experiments`, which the SDK honours).
- Every breadcrumb, event and transaction passes the content scrubber
  (`src/observability/sentryScrub.ts`, BOI-25), a copy of GoodParts' (GOO-865) held identical by
  a parity test: a denylist of content keys filtered at any depth (reflection `body`, `moods`,
  intentions, notes, prompts, names), PostgREST and Postgres `details`/`hint` stripped from error
  text, strings capped, request data dropped. It fails closed: an event it cannot scrub is cut
  down to its exception types and stack, and a breadcrumb it cannot scrub is dropped. Console
  breadcrumbs are dropped from release builds, and token and signature query parameters are
  filtered from HTTP breadcrumb URLs. Native crashes bypass it; the Sentry project's server-side
  scrubbers cover those.
- **No account id reaches Sentry (GOO-1016).** Every Feeling Mindful app shares one sign-in, so
  a Supabase uid on Sentry events would let one person's reports be joined across apps.
  BecomingOne never sets a Sentry user, and `sendDefaultPii` is false;
  `sentryPrivacyContract.test.ts` scans every non-test `.ts`/`.tsx` file under `src/` and `app/`
  for `Sentry.setUser`, a scope's `setUser` or `setUser` imported from Sentry. `beforeSendEvent`
  and `beforeSendTransactionEvent` then drop `user` from every JS event, whatever it holds. That
  includes the native installation id the SDK's `DeviceContext` integration copies onto a JS
  event that has no user (`@sentry/react-native` 7.11.0 `devicecontext.js:38-40`; integration
  hooks run while the event is prepared, before `beforeSend`, `@sentry/core` `client.js:800-812`).
  So JS events reach Sentry with no user. What still carries an id, the exact list:
  - native crash reports carry Sentry's per-install installation id as the user id, since no user
    is ever set (iOS `SentryInstallation`, Android `Installation.id`);
  - release-health sessions carry that installation id as `did`.
  That id is random and created by Sentry for this app on this device, never the account id, but
  every account used on the device shares it. Native reports bypass `beforeSend`, so this cannot
  be scrubbed in JS. Existing Sentry issues are not re-keyed. Sentry's data for the last 30 days
  held only installation-id-shaped user ids, no uid.
- `metro.config.js` builds with `getSentryExpoConfig` so JS stack frames can be symbolicated;
  automatic source-map upload is disabled in `app.json` and in the store build profiles.
- `playbackLog()` (`src/playback/log.ts`) writes a Sentry breadcrumb for every playback step
  and logs to the console only in development.
- Failures in the playback path, the reflection save, `recordSession` and sign-in go to
  `Sentry.captureException` with an `area` tag and a `stage` or `provider` tag.
- `redactUrl()` strips query string and fragment from any URL before it is logged or
  attached, and the reflection save reports only whether text existed and how many moods
  were chosen:

From `app/reflection/[lessonId].tsx`:

```tsx
  const handleSave = (payload: { body: string; moods: readonly string[] }) => {
    // Fire-and-forget. Reflection dismisses immediately; the user should
    // never be stuck on a save error after a contemplative practice. A
    // failed write is reported to Sentry, never swallowed. Only the lesson
    // id and shape go with it: the reflection text is private.
    if (!lessonId) return;
    if (!payload.body && payload.moods.length === 0) return;
    void saveReflection({
      lessonId,
      body: payload.body,
      moods: payload.moods,
    }).catch((err: unknown) => {
      Sentry.captureException(err, {
        tags: { area: 'reflection', stage: 'save' },
        // `bodyPresent`, not `hasBody`: a key ending in `body` is on the scrubber's denylist.
        extra: { lessonId, bodyPresent: payload.body.length > 0, moodCount: payload.moods.length },
      });
    });
  };
```

## Rationale

The comments record each part. `src/playback/log.ts`: breadcrumbs "were being duplicated
against raw console.log calls at every catch site; this collapses both into one call so
instrumentation can't drift". `manager.ts`: "every silent catch here was making playback
errors invisible in production". `redactUrl.ts`: "a signed download URL's access token never
reaches device logs, Sentry breadcrumbs, or error extras". The reflection route: "A failed
write is reported to Sentry, never swallowed. Only the lesson id and shape go with it: the
reflection text is private." `useSessionLifecycle.ts` cites a "repo convention: no silent
catches on durable writes".

The launch message is marked temporary in `app/_layout.tsx`: "Remove once we see events
landing reliably". The full trace rate, marked "during initial rollout — reduce once
baseline is established", came down to 5% with the scrubber (BOI-25).

## Alternatives Considered

Alternatives not documented in existing codebase.

## Outcomes

Shanks Awareness Training runs these same capture and breadcrumb calls. Since goodparts-qn8
(2026-10-30) it calls `Sentry.init` in `apps/shanks-awareness/src/sentry.ts`, to its own project,
`shanks-awareness`, with this module's wiring. `apps/shanks-awareness/src/sentryWiring.test.ts`
fails if that init does not install `becomingone/src/observability/sentry`'s hooks, so both apps
share this scrubber rather than keep copies. A change to it changes what Shanks sends, and
shanks-web's privacy policy describes it.

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Guided Session Playback](../intent/feature-guided-session-playback.md)
- [Feature: Post-Session Reflection](../intent/feature-session-reflection.md)
- [Decision: Technology Stack](001-tech-stack.md)
- [Decision: Anonymous-First Auth with Apple and Google Linking](004-anonymous-first-auth.md)
- [Decision: EAS Build and Submit, Fastlane for Metadata Only](013-release-tooling.md)
- [Pattern: Redacted Playback Telemetry](../knowledge/patterns/redacted-telemetry.md)
- [Decision: Technology Stack](../../../shanks-awareness/context/decisions/001-tech-stack.md)
  — Shanks mesh: the app that runs these calls without initializing Sentry.

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
