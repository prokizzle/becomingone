// User reflections — post-session journal entries, kept in the practice log on this phone in both
// apps (SAT-135, BOI-42). They are never written to Firestore or Supabase.

import type { Timestamp } from '@react-native-firebase/firestore';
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

/** Saves a new reflection to the practice log on this phone and returns its id. */
export async function saveReflection(input: SaveReflectionInput): Promise<string> {
  // Practice data stays on this phone in both apps (SAT-135, BOI-42), whatever the backend.
  return routedSaveReflection(input);
}
