# Decision: Anonymous-First Auth with Apple and Google Linking

> **Superseded by [decision 020](020-anonymous-only-practice-on-device.md) (BOI-42, 2026-10-13).**
> BecomingOne is anonymous-only: Apple and Google sign-in, linking and merge claims are removed.
> The anonymous-first start stands. The reasoning below is history.

## Context

Reflections and completion state belong to a user, so the app needs a user id before the
first session ends. Asking for an account on first launch, before anyone has heard a
meditation, is a barrier. The plan `docs/plans/2026-06-20-real-auth-setup.md` replaced an
onboarding placeholder whose every button led straight to the tabs with real Apple and
Google sign-in.

## Decision

Every install signs in anonymously at launch, and Apple or Google sign-in later upgrades
that same account instead of creating a new one.

- `useSessionLifecycle` (mounted in the root layout) calls `ensureAnonymousAuth()` once and
  does not await it; the UI paints immediately and reads that need a uid await it
  themselves.
- `ensureAnonymousAuth()` returns the current user, or starts one anonymous sign-in and
  caches the in-flight promise so concurrent callers share it. A failed attempt clears the
  cache so the next call retries.
- `signInWithApple()` builds a nonce with `expo-crypto`, gets an identity token from
  `expo-apple-authentication`, and links it. `signInWithGoogle()` gets an id token from
  `@react-native-google-signin/google-signin` (configured with `extra.googleWebClientId`
  from `app.json`) and links it.
- Linking keeps the anonymous user's data. If the identity already belongs to another
  account, the app signs into that account instead:

From `src/firebase/auth.ts`:

```ts
async function linkOrSignIn(
  credential: AuthCredential,
): Promise<User> {
  // Ensure the anonymous session exists before deciding link-vs-sign-in. If the
  // root-layout bootstrap is still in flight (or failed), currentUser would be
  // null and we'd create a fresh account — orphaning the anonymous user's data.
  const current = await ensureAnonymousAuth().catch(() => getAuth().currentUser);
  if (current?.isAnonymous) {
    try {
      const result = await linkWithCredential(current, credential);
      return result.user;
    } catch (err) {
      const code = (err as { code?: string }).code;
      // The identity is already attached to another account — sign into that
      // one instead (anonymous-only data is not carried over in this case).
      if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
        const result = await signInWithCredential(getAuth(), credential);
        return result.user;
      }
      throw err;
    }
  }
  const result = await signInWithCredential(getAuth(), credential);
  return result.user;
}
```

- In Supabase mode the same flow uses `supabase.auth.linkIdentity` with the id token and
  falls back to `signInWithIdToken` only when the error code is `identity_already_exists`
  (`src/supabase/auth.ts`, `src/supabase/identityConflict.ts`).
- `app/onboarding/auth.tsx` treats the provider cancel codes (`ERR_REQUEST_CANCELED`,
  `SIGN_IN_CANCELLED`, `-5`, `1001`) as a silent back-out. Any other error goes to Sentry
  and shows an alert. The Apple button renders on iOS only (`src/screens/onboarding/Auth.tsx`).
- There is no email and password sign-in and no sign-out.

## Rationale

Recorded in `docs/plans/2026-06-20-real-auth-setup.md`: real Apple and Google sign-in
"links to the existing anonymous user (preserving reflections/progress), falling back to
signing into the existing account if the identity is already in use", and "Maybe later —
explore first" keeps the anonymous session. The Supabase spec
(`docs/supabase-backend-spec.md` §4) adds that `linkIdentity` is "the direct analog" of the
Firebase link flow and that one linked identity gives one user id across the apps that share
the Supabase project.

The comment in `src/firebase/auth.ts` records why the Apple, crypto and Google modules are
imported lazily inside the functions: a top-level import triggers a native-module require
that throws under Jest. `linkOrSignIn` awaits `ensureAnonymousAuth()` first because a null
`currentUser` during the bootstrap would otherwise create a fresh account and orphan the
anonymous user's data.

## Alternatives Considered

Alternatives not documented in existing codebase.

## Outcomes

The Supabase branch still carries "VERIFY ON DEVICE (Task 6.3)" comments: the plan asks for
an on-device check that `linkIdentity` links rather than replaces the session, and that the
id-token link path reports `identity_already_exists`. The real-auth plan lists Android
Google sign-in as needing signing fingerprints added to the Firebase Android app.

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Account Sign-In](../intent/feature-account-sign-in.md)
- [Decision: Firebase by Default, Supabase Behind a Flag](002-firebase-default-supabase-flag.md)
- [Decision: Sentry Error Reporting with Redacted Telemetry](015-sentry-observability.md)
- [Pattern: Flag-Branched Backend Entry Point](../knowledge/patterns/flag-branched-entry-point.md)
- [Pattern: Lazy Native Module Import](../knowledge/patterns/lazy-native-import.md)
- [Decision: Anonymous-First Accounts with Apple Upgrade](../../../shanks-awareness/context/decisions/008-anonymous-first-accounts.md)
  — Shanks mesh: the same functions used from the Shanks screens.

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
