import { router } from 'expo-router';
import { useNavigateOnce } from '../../src/navigation/useNavigateOnce';
import { Intentions } from '../../src/screens/onboarding/Intentions';
import { useOnboardingStore } from '../../src/state/onboardingStore';

export default function IntentionsRoute() {
  const navigateOnce = useNavigateOnce();
  const intentions = useOnboardingStore((s) => s.intentions);
  const intentionsTouched = useOnboardingStore((s) => s.intentionsTouched);
  const setIntentions = useOnboardingStore((s) => s.setIntentions);
  return (
    <Intentions
      initialSelected={intentions}
      hasBeenTouched={intentionsTouched}
      onContinue={(selected) => {
        setIntentions(selected);
        navigateOnce(() => router.push('/onboarding/rhythm'));
      }}
      onSkip={(selected) => {
        // Persist whatever the user had visible when they hit Skip —
        // back-nav-then-skip should not silently revert their selection.
        setIntentions(selected);
        navigateOnce(() => router.push('/onboarding/rhythm'));
      }}
    />
  );
}
