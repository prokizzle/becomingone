// User reflections — post-session journal entries.
//
// Stored under `users/{uid}/reflections/{auto-id}` to match the
// per-user, uid-scoped pattern the iOS / Android apps use. Firestore
// security rules already allow authenticated reads + writes on
// `users/{uid}/**` for the matching uid.

import { addDoc, collection, getFirestore, Timestamp, serverTimestamp } from '@react-native-firebase/firestore';
import { ensureAnonymousAuth } from './auth';
import { USE_SUPABASE } from '../supabase/config';
import { saveReflection as routedSaveReflection } from '../practiceLog/router';

export interface ReflectionRecord {
  id: string;
  lessonId: string;
  body: string;
  moods: readonly string[];
  createdAt: Timestamp;
  serverCreatedAt?: Timestamp;
}

interface SaveReflectionInput {
  lessonId: string;
  body: string;
  moods: readonly string[];
}

/**
 * Writes a new reflection under the current user's reflections
 * subcollection. Returns the generated doc id. Caller should
 * await the anonymous-auth bootstrap before calling (we await it
 * here defensively too — idempotent).
 */
export async function saveReflection(input: SaveReflectionInput): Promise<string> {
  if (USE_SUPABASE) return routedSaveReflection(input);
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
