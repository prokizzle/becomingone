import { router } from 'expo-router';
import { useNavigateOnce } from '../../src/navigation/useNavigateOnce';
import { Premise } from '../../src/screens/onboarding/Premise';

export default function PremiseRoute() {
  const navigateOnce = useNavigateOnce();
  return (
    <Premise
      onContinue={() => navigateOnce(() => router.push('/onboarding/primer'))}
      onSkip={() => navigateOnce(() => router.push('/onboarding/intentions'))}
    />
  );
}
