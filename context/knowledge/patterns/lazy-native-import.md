# Pattern: Lazy Native Module Import

## Description

Native-only packages that a module needs in only one or two functions are loaded with a
dynamic `await import()` inside those functions, never at the top of the file. Importing the
module then evaluates cleanly under Jest, where the native side of these packages is
missing, so every test that reaches the file through another import keeps working.

## When to Use

- A module that many other modules import (the auth module is imported by every data hook)
  needs a native package for one rarely called function.
- The package throws on a top-level `require` when its native module is absent.
- Not for modules the whole app needs at startup: those are imported normally and mocked in
  tests (`expo-constants` in `jest.setup.ts`, the audio module in `manager.test.ts`).

## Pattern

1. Leave the native package out of the top-level imports.
2. Inside the function, `await import('<package>')` and use the namespace or named export it
   returns.
3. Cache any one-time setup the package needs (`GoogleSignin.configure`) in a module-level
   flag so it runs once.
4. Write a comment at the top of the file saying why the imports are lazy, so the next change
   does not hoist them.
5. `jest.config.js` adds `@babel/plugin-transform-dynamic-import` to the Babel transform so
   Jest can run the dynamic imports.

## Example

From `src/firebase/auth.ts`:

```ts
// NB: expo-apple-authentication / expo-crypto / google-signin are imported
// LAZILY inside the sign-in functions below. Importing them at module top level
// triggers a native-module require that throws under Jest, which would break
// every test that transitively imports this file.
  // ...
  const AppleAuthentication = await import('expo-apple-authentication');
  const Crypto = await import('expo-crypto');
```

From `src/supabase/auth.ts`:

```ts
// NB: expo-apple-authentication / expo-crypto / google-signin / expo-constants
// are imported LAZILY inside the sign-in functions below, mirroring the Firebase
// file. Importing them at module top level triggers a native-module require that
// throws under Jest, which would break every test that transitively imports this
// file (src/firebase/auth.ts imports it for the flag-branch).
  // ...
  const AppleAuthentication = await import('expo-apple-authentication');
  const Crypto = await import('expo-crypto');
```

## Files Using This Pattern

- `src/firebase/auth.ts` — `expo-apple-authentication`, `expo-crypto`,
  `@react-native-google-signin/google-signin` and `expo-constants` inside the sign-in
  functions.
- `src/supabase/auth.ts` — the same packages inside the Supabase sign-in functions.
- `jest.config.js` — the dynamic-import Babel plugin that the pattern depends on.

## Related

- [Decision: Anonymous-First Auth with Apple and Google Linking](../../decisions/004-anonymous-first-auth.md)
- [Feature: Account Sign-In](../../intent/feature-account-sign-in.md)
- [Pattern: Flag-Branched Backend Entry Point](flag-branched-entry-point.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
