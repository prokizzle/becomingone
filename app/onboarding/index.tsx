import { router } from 'expo-router';
import { useNavigateOnce } from '../../src/navigation/useNavigateOnce';
import { Welcome } from '../../src/screens/onboarding/Welcome';

export default function OnboardingIndex() {
  const navigateOnce = useNavigateOnce();
  return (
    <Welcome
      onBegin={() => navigateOnce(() => router.push('/onboarding/premise'))}
    />
  );
}
