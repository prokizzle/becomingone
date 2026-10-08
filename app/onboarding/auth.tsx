import { Alert } from 'react-native';
import { router } from 'expo-router';
import { Auth } from '../../src/screens/onboarding/Auth';
import { signInWithApple, signInWithGoogle } from '../../src/firebase/auth';
import { markOnboardingComplete } from '../../src/navigation/onboardingGateInstance';
import { attemptSignIn } from '../../src/navigation/signInErrors';
import { signInFeedback } from '../../src/navigation/signInFeedback';

export default function AuthRoute() {
  // Onboarding ends here, by signing in or by exploring first; the flag keeps later launches out of
  // it (BOI-33). markOnboardingComplete never throws, and this launch remembers it regardless.
  const enterApp = async () => {
    await markOnboardingComplete();
    router.replace('/(tabs)');
  };

  // A cancel stays here silently; a failure is reported and the user is told (signInErrors.ts).
  const handle = (signIn: () => Promise<unknown>, provider: string) => async () => {
    if ((await attemptSignIn(signIn, provider, signInFeedback(Alert))) === 'signed-in') await enterApp();
  };

  return (
    <Auth
      onApple={handle(signInWithApple, 'apple')}
      onGoogle={handle(signInWithGoogle, 'google')}
      // "Explore first" keeps the anonymous session — no sign-in.
      onExplore={enterApp}
      onBack={() => router.back()}
    />
  );
}
