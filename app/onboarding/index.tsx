import { router } from 'expo-router';
import { Welcome } from '../../src/screens/onboarding/Welcome';

export default function OnboardingIndex() {
  return (
    <Welcome
      onBegin={() => router.push('/onboarding/premise')}
    />
  );
}
