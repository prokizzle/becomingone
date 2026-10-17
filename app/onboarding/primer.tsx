import { router } from 'expo-router';
import { useNavigateOnce } from '../../src/navigation/useNavigateOnce';
import { Primer } from '../../src/screens/onboarding/Primer';

export default function PrimerRoute() {
  const navigateOnce = useNavigateOnce();
  return (
    <Primer
      onContinue={() => navigateOnce(() => router.push('/onboarding/intentions'))}
      onSkip={() => navigateOnce(() => router.push('/onboarding/intentions'))}
    />
  );
}
