# Decision: Anonymous-Only, With Practice Data on the Phone

## Context

BecomingOne started every install on an anonymous account and offered Apple or Google sign-in to
keep its history (decision 004), with merge claims carrying anonymous history into an existing
account (BOI-21). Reflections and session history were written to Firestore on the Firebase path
and to Supabase on the Supabase path. Shanks went anonymous-only with its practice data on the phone
first (Shanks decisions 023 and 025). On 2026-10-13 Nick decided BecomingOne follows (BOI-42).
BecomingOne has not shipped, so no user loses data. It supersedes the account half of BOI-22.

## Decision

- **Practice data stays on the phone, on either backend.**
  - The device practice log moves from Shanks into the shared code (`src/practiceLog/deviceLog.ts`).
    It is parameterised by key prefix, the prefixes "Delete my data" clears, and the app name.
  - BecomingOne registers its own log (`becomingOneLog.ts`, `becomingone-log-v1:`) at startup.
  - `practiceStoreFor` returns `device` for both catalogs.
  - The reflection save, the played set, the recent list, the next-lesson pick and the session record
    all go through the practice-log switch. Nothing is written to Firestore or Supabase; on the
    Firebase path only the catalog read stays on Firestore.
- **No sign-in.**
  - Removed from both apps' shared code: Apple and Google sign-in, sign-out, account switching and
    merge claims, the account state and screen, and SAT-139's `ACCOUNT_LINKING`.
  - Onboarding drops "I already have an account" and ends on "Your practice is ready" with one
    "Begin". That screen keeps the 12-month note and the approved Terms line.
  - Home drops its Account button.
  - `expo-apple-authentication` and `@react-native-google-signin/google-signin` are uninstalled from
    both apps, and `app.json` drops the applesignin entitlement, both plugins and
    `googleWebClientId`. Shanks' `withoutAppleSignIn` plugin goes with the package.
- **Delete my data** replaces Settings' Account row (Supabase builds only):
  - It runs the shared anonymous-account deletion, then clears the device log and the onboarding flag
    (`clearBecomingOneDevice`) and returns to onboarding.
  - Its confirm is built from `WIPED_ON_PHONE`.
  - The Firebase build has no server account to delete through the RPC, so it shows only the licenses
    until BOI-20 moves it to Supabase. There, practice data on the phone goes when the app is
    deleted.
- **Privacy manifest** (new): no tracking. It declares the anonymous user ID (linked, to run the
  account) and Sentry's crash and performance data (not linked: no `setUser`, no default PII). The
  required-reason APIs are those GoodParts and Shanks declare.
- **The 12-month note** is the anonymous-only wording Nick approved for Shanks, now shared.

## Rationale

With practice data on the phone, an account only identifies the phone to the catalog and the bind;
sign-in would keep nothing. One delete that removes the server account and the phone's copy matches
what a person expects from "Delete my data". Removing the sign-in code, instead of switching it off,
lets both apps drop two native packages.

## Alternatives Considered

- **Keep the sign-in code behind a switch.** Rejected: dead code that still needs its native
  packages, its tests and its privacy disclosures.
- **A Firebase-side delete for the current BecomingOne build.** Rejected, as in BOI-22: ADR 021 D16
  takes BecomingOne's first release Supabase-only (BOI-20).

## Outcomes

- Fingerprints move, so this is a store build: BecomingOne iOS `9e091c78…` → `81b17025…`, Android
  `45d9bcc7…` → `39be2d5a…`. Shanks also moves, because both packages left its lockfile: iOS
  `a7329a73…` → `11d05318…`, Android `e852867d…` → `ed090c93…`.
- After the first BecomingOne store build, its client writes to `reflections` and
  `meditation_sessions` can be revoked, as SAT-138 did for Shanks (BOI-42 note).

## Related

- [Decision: Anonymous-First Auth with Apple and Google Linking](004-anonymous-first-auth.md) — superseded
- [Decision: Reflections as the Completion Signal](009-reflection-as-completion.md)
- [Decision: Idempotent Session Records](010-idempotent-session-records.md)
- [Decision: BecomingOne Source as the Shared Engine for Shanks](018-shared-engine-for-shanks.md)
- [Feature: Account](../intent/feature-account-sign-in.md)
- [Feature: Onboarding Introduction](../intent/feature-onboarding-introduction.md)
- [Shanks Decision: Practice Data Stays on the Device](../../../shanks-awareness/context/decisions/023-practice-data-on-device.md)
- [Shanks Decision: Anonymous-Only Accounts](../../../shanks-awareness/context/decisions/025-anonymous-only-accounts.md)

## Status

- **Created**: 2026-10-13
- **Status**: Accepted (BOI-42)
