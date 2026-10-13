# Feature: Account

## What

Every install gets a private anonymous account on first launch without the person doing
anything. There is no sign-in (BOI-42, decision 020). Reflections and session history stay on
the phone, on either backend. With the Supabase backend, Settings offers "Delete my data", which
deletes the anonymous account and clears the phone, and the app starts again at onboarding.

## Why

Asking for an account before someone has heard a single meditation drives people away. With
practice data on the phone, a signed-in account would keep nothing, so there is none to offer.

## Acceptance Criteria

- [x] A private account is created automatically the first time the app runs, without any
      prompt.
- [x] The app does not wait for that account before showing its first screen.
- [x] No screen offers Apple or Google sign-in, and the app has no Sign in with Apple
      entitlement (the sign-in criteria that stood here are superseded by decision 020).
- [x] Reflections and session history are kept in the practice log on the phone and never
      sent to Firestore or Supabase.
- [x] With the Supabase backend, Settings offers "Delete my data". After a confirm it deletes
      the anonymous account and everything saved to it, clears the practice log, the resume
      positions and the onboarding flag from the phone, and returns to onboarding. Cancel
      deletes nothing; offline, nothing is deleted and the person is asked to try again. The
      Firebase build shows only the licenses until BOI-20.

## Related

- [Project Intent](project-intent.md)
- [Feature: Onboarding Introduction](feature-onboarding-introduction.md)
- [Decision: Firebase by Default, Supabase Behind a Flag](../decisions/002-firebase-default-supabase-flag.md)
- [Decision: Anonymous-First Auth with Apple and Google Linking](../decisions/004-anonymous-first-auth.md) — superseded
- [Decision: Anonymous-Only, With Practice Data on the Phone](../decisions/020-anonymous-only-practice-on-device.md)
- [Pattern: Flag-Branched Backend Entry Point](../knowledge/patterns/flag-branched-entry-point.md)
- [Pattern: Lazy Native Module Import](../knowledge/patterns/lazy-native-import.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
