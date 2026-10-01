# Pattern: Redacted Playback Telemetry

## Description

Every failure on a durable path is reported to Sentry, never swallowed, and every report is
shaped so it carries no secret and no private text. URLs pass through `redactUrl()`, which
keeps only origin and path. Reflection failures report the lesson id and the shape of the
entry, never its body. Routine playback steps become Sentry breadcrumbs through one logger
that prints to the console only in development.

## When to Use

- Catching an error in playback, chunk resolution, reflection saving, session recording or
  sign-in.
- Logging or attaching anything that may contain a signed download URL.
- Adding a playback trace point: use `playbackLog()` instead of `console.log` or a direct
  `Sentry.addBreadcrumb`.

## Pattern

1. Call `Sentry.captureException(err, { tags: { area, stage }, extra })` in the `catch`.
2. Pass every URL through `redactUrl()` before it goes into `extra`, a breadcrumb or a log
   line; use `'[redacted]'` when the helper returns nothing.
3. For user content, report derived facts only (`bodyPresent`, `moodCount`). Name them so
   they miss the scrubber's denylist (`src/observability/sentryScrub.ts`): a key that is, or
   ends in, a content word (`body`, `note`, `reflection`, `prompt`) is sent as `[Filtered]`.
   The scrubber is the backstop, not the plan.
4. Use `playbackLog(level, message, data)` for trace steps; it adds a `playback` breadcrumb
   and logs to the console only when `__DEV__`.
5. Stay silent only where the code says why: an ambient URL that fails to resolve is
   expected when no ambient file exists, and the player hides the toggle instead.

## Example

From `src/playback/redactUrl.ts`:

```ts
/**
 * Redact a URL for logging and telemetry: strips the query string and fragment, so a signed
 * download URL's access token never reaches device logs, Sentry breadcrumbs, or error extras.
 * Returns just origin + path.
 */
export function redactUrl(url: string | undefined | null): string | undefined {
  if (url == null) return undefined;
  const stripped = url.split(/[?#]/, 1)[0] ?? '';
  return stripped || '[redacted]';
}
```

From `src/playback/PlayerRoute.tsx`:

```tsx
        Sentry.captureException(err, {
          tags: { area: 'playback', stage: 'resolve-chunk-url' },
          // Firestore can hold an already-signed URL; never send its token to Sentry.
          extra: { chunkId: c.id, audioUrl: redact(c.audioUrl), meditationId: c.meditationId },
        });
```

From `src/playback/manager.ts`:

```ts
      // Surface the failure to Sentry — every silent catch here was
      // making playback errors invisible in production.
      Sentry.captureException(err, {
        tags: { area: 'playback', stage: 'prepare' },
        extra: {
          lessonId: args.lessonId,
          chunkCount: args.chunks.length,
          targetDurationMs: args.targetDurationMs,
          firstChunkUrl: redactUrl(args.chunks[0]?.url),
        },
      });
```

## Files Using This Pattern

- `src/playback/redactUrl.ts` and `redactUrl.test.ts` — the helper and its tests.
- `src/playback/log.ts` — `playbackLog()`.
- `src/playback/PlayerRoute.tsx` — dropped chunks and URL resolution steps.
- `src/playback/manager.ts` — failed `prepare()`, with the first chunk URL redacted.
- `app/reflection/[lessonId].tsx` — failed reflection save, with shape only.
- `src/navigation/useSessionLifecycle.ts` — failed `recordSession`.
- `app/onboarding/auth.tsx` — failed sign-in, tagged by provider.

## Related

- [Decision: Sentry Error Reporting with Redacted Telemetry](../../decisions/015-sentry-observability.md)
- [Feature: Guided Session Playback](../../intent/feature-guided-session-playback.md)
- [Feature: Post-Session Reflection](../../intent/feature-session-reflection.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
