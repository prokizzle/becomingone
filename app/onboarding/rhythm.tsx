import { router } from 'expo-router';
import { useNavigateOnce } from '../../src/navigation/useNavigateOnce';
import { Rhythm } from '../../src/screens/onboarding/Rhythm';
import { useOnboardingStore } from '../../src/state/onboardingStore';

export default function RhythmRoute() {
  const navigateOnce = useNavigateOnce();
  const rhythm = useOnboardingStore((s) => s.rhythm);
  const setRhythm = useOnboardingStore((s) => s.setRhythm);
  return (
    <Rhythm
      initialRhythm={rhythm}
      onContinue={(next) => {
        setRhythm(next);
        navigateOnce(() => router.push('/onboarding/ready'));
      }}
      onSkip={(next) => {
        // Persist current visible rhythm before leaving — back-nav-then-skip
        // should not revert to the prior store value.
        setRhythm(next);
        navigateOnce(() => router.push('/onboarding/ready'));
      }}
    />
  );
}
