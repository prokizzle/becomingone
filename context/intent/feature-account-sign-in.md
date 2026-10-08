# Feature: Account Sign-In

## What

Every install gets a private account on first launch without the person doing anything, so
reflections and progress have somewhere to live from the first session. From the sign-in
screen at the end of the introduction, the person can continue with Apple or Google to
turn that account into one they can recover, or choose "Maybe later — explore first" and
keep using the app as they are.

## Why

Asking for an account before someone has heard a single meditation drives people away.
Starting everyone on a private account removes that barrier. Offering Apple and Google
sign-in later, and carrying the existing history into the signed-in account, means nobody
loses what they have already written by deciding to sign in.

## Acceptance Criteria

- [x] A private account is created automatically the first time the app runs, without any
      prompt.
- [x] The app does not wait for that account before showing its first screen.
- [x] The sign-in screen offers Google, Apple on iPhone, and a way to continue without
      signing in.
- [x] Signing in with Apple or Google attaches that identity to the existing account, so
      earlier reflections and progress stay with the person.
- [x] If the Apple or Google identity already belongs to another account, the person is
      signed into that account instead. On Supabase, history from the unsigned account is
      carried over with a merge claim (BOI-21). On Firebase it is not.
- [x] Backing out of the Apple or Google prompt returns to the sign-in screen with no error
      message.
- [x] A sign-in that fails for any other reason tells the person it failed and asks them to
      try again.
- [x] A successful sign-in, or choosing to explore first, takes the person into the main
      app.
- [x] Sign-in is also available after onboarding, from the account screen. Home's account
      button and the Settings Account row open it (BOI-33).
- [x] A signed-in person sees which provider they used and can sign out. Signing out leaves
      them on a fresh private account on this device (BOI-33).
- [x] There is no email and password sign-in.

## Related

- [Project Intent](project-intent.md)
- [Feature: Onboarding Introduction](feature-onboarding-introduction.md)
- [Decision: Firebase by Default, Supabase Behind a Flag](../decisions/002-firebase-default-supabase-flag.md)
- [Decision: Anonymous-First Auth with Apple and Google Linking](../decisions/004-anonymous-first-auth.md)
- [Pattern: Flag-Branched Backend Entry Point](../knowledge/patterns/flag-branched-entry-point.md)
- [Pattern: Lazy Native Module Import](../knowledge/patterns/lazy-native-import.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
