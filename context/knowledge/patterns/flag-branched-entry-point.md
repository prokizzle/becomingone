# Pattern: Flag-Branched Backend Entry Point

## Description

Each public data or auth function keeps one name and one return shape, and checks
`USE_SUPABASE` as its first statement. When the flag is on it delegates to a sibling in
`src/supabase/`; otherwise the Firebase code below runs unchanged. Callers import from
`src/firebase/` and never learn which backend answered.

## When to Use

- Adding or changing any read, write, subscription or sign-in entry point while both backends
  exist.
- Not for code that only one backend has (the Supabase `recordSession` is called under an
  explicit `USE_SUPABASE` check in `useSessionLifecycle`, because Firebase has no equivalent).

## Pattern

1. Put the Supabase implementation in `src/supabase/` and have it return the app's existing
   model types, using the row mappers
   ([Pattern: Shape-Preserving Row Mapper](shape-preserving-row-mapper.md)).
2. In the Firebase entry point, import `USE_SUPABASE` from `src/supabase/config` and the
   sibling function, aliased when names collide (`sbSaveReflection`, `sbGetCourse`).
3. Make the branch the first statement and `return` from it, so the Firebase path below is
   byte-for-byte what it was.
4. Keep native-module imports in the Supabase sibling lazy as well
   ([Pattern: Lazy Native Module Import](lazy-native-import.md)), since the Firebase module
   imports it at top level.
5. Where the Firebase type is richer than the Supabase data (the auth `User`), return a
   minimal object with the one field callers read (`{ uid }`), cast to the Firebase type.

## Example

From `src/firebase/reflections.ts`:

```ts
export async function saveReflection(input: SaveReflectionInput): Promise<string> {
  if (USE_SUPABASE) return sbSaveReflection(input);
  const user = await ensureAnonymousAuth();
  const ref = await addDoc(collection(getFirestore(), 'users', user.uid, 'reflections'), {
      lessonId: input.lessonId,
      body: input.body,
      moods: [...input.moods],
      createdAt: Timestamp.now(),
      serverCreatedAt: serverTimestamp(),
    });
  return ref.id;
}
```

From `src/firebase/auth.ts`:

```ts
export function ensureAnonymousAuth(): Promise<User> {
  if (USE_SUPABASE) {
    // The only consumer (app/_layout.tsx) ignores the return value, but keep
    // the type correct: every reader downstream uses only `.uid`.
    return ensureSupabaseAuth().then(
      (uid) => ({ uid }) as unknown as User,
    );
  }
```

## Files Using This Pattern

- `src/firebase/auth.ts` — `ensureAnonymousAuth`, `useAuthUser`, `signInWithApple`,
  `signInWithGoogle`.
- `src/firebase/reflections.ts` — `saveReflection`.
- `src/firebase/useMeditations.ts`, `useCourses.ts`, `useSingleMeditations.ts`,
  `useCourseDetail.ts`, `useMeditationDetail.ts` — catalog reads.
- `src/firebase/usePlayedLessonIds.ts`, `useRecentReflections.ts` — reflection subscriptions.
- `src/firebase/useNextUnplayedMeditation.ts` — exported but not used by any route.
- `src/playback/PlayerRoute.tsx` — passes `USE_SUPABASE` into `isPlayableWithoutSigning` to
  choose how chunk URLs are resolved.

## Related

- [Decision: Firebase by Default, Supabase Behind a Flag](../../decisions/002-firebase-default-supabase-flag.md)
- [Decision: Anonymous-First Auth with Apple and Google Linking](../../decisions/004-anonymous-first-auth.md)
- [Decision: Idempotent Session Records](../../decisions/010-idempotent-session-records.md)
- [Feature: Account Sign-In](../../intent/feature-account-sign-in.md)
- [Feature: Post-Session Reflection](../../intent/feature-session-reflection.md)
- [Pattern: Async Result Hook](async-result-hook.md)
- [Pattern: Shape-Preserving Row Mapper](shape-preserving-row-mapper.md)
- [Pattern: Lazy Native Module Import](lazy-native-import.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
