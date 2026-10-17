import { router } from 'expo-router';
import { Ready } from '../../src/screens/onboarding/Ready';
import { markOnboardingComplete } from '../../src/navigation/onboardingGateInstance';
import { useNavigateOnce } from '../../src/navigation/useNavigateOnce';

export default function ReadyRoute() {
  const navigateOnce = useNavigateOnce();
  // Onboarding ends here; the flag keeps later launches out of it (BOI-33). BecomingOne is
  // anonymous-only (BOI-42), so there is nothing to sign in to. markOnboardingComplete never throws,
  // and this launch remembers it regardless.
  const enterApp = async () => {
    await markOnboardingComplete();
    router.replace('/(tabs)');
  };

  return <Ready onBegin={() => navigateOnce(enterApp)} onBack={() => navigateOnce(() => router.back())} />;
}
