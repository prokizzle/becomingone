// Supabase auth glue: the anonymous session and its app bind.
//
// Both meditation apps are anonymous-only (Shanks since SAT-139, BecomingOne since BOI-42): there
// is no Apple or Google sign-in, no account switch and no merge claim. This file is the
// Supabase-mode counterpart to src/firebase/auth.ts and is reached only when USE_SUPABASE is true.

export { ensureSupabaseAuth } from './config';
export { ensureAppSessionBound } from './appSessionBind';
