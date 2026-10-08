import { AnonymousHistoryAtRiskError } from '../supabase/accountLink';

/** Codes that mean "the user backed out": benign, no report, no message. */
const CANCEL_CODES = new Set([
  'ERR_REQUEST_CANCELED', // expo-apple-authentication
  'SIGN_IN_CANCELLED', // @react-native-google-signin
  '-5', // google-signin native cancel
  '1001', // apple native cancel
]);

export function isSignInCancel(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const code = (err as { code?: unknown }).code;
  return code != null && CANCEL_CODES.has(String(code));
}

export interface SignInFeedback {
  report: (err: unknown, provider: string) => void;
  alert: (title: string, message: string) => void;
}

export type SignInAttempt = 'signed-in' | 'cancelled' | 'failed';

/**
 * Runs a sign-in for any screen that offers one (onboarding, the account screen; BOI-33): a cancel
 * is silent; any other failure is reported and the person is told, so a failed sign-in never
 * silently leaves them where they were. Never throws.
 */
export async function attemptSignIn(
  signIn: () => Promise<unknown>,
  provider: string,
  feedback: SignInFeedback,
): Promise<SignInAttempt> {
  try {
    await signIn();
    return 'signed-in';
  } catch (err) {
    if (isSignInCancel(err)) return 'cancelled';
    feedback.report(err, provider);
    if (err instanceof AnonymousHistoryAtRiskError) {
      feedback.alert(
        'Sign-in paused',
        'We couldn’t safely move your reflections from this device yet. Check your connection and try again.',
      );
    } else {
      feedback.alert('Sign-in failed', 'Something went wrong signing you in. Please try again.');
    }
    return 'failed';
  }
}
