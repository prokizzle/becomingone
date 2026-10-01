import * as Sentry from '@sentry/react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Reflection } from '../../src/screens/Reflection';
import { saveReflection } from '../../src/firebase';

export default function ReflectionRoute() {
  const { lessonId, popPlayer } = useLocalSearchParams<{
    lessonId: string;
    popPlayer?: string;
  }>();
  const router = useRouter();

  const dismiss = () => {
    if (popPlayer === 'true') {
      router.dismiss(2);
    } else {
      router.back();
    }
  };

  const handleSave = (payload: { body: string; moods: readonly string[] }) => {
    // Fire-and-forget. Reflection dismisses immediately; the user should
    // never be stuck on a save error after a contemplative practice. A
    // failed write is reported to Sentry, never swallowed. Only the lesson
    // id and shape go with it: the reflection text is private.
    if (!lessonId) return;
    if (!payload.body && payload.moods.length === 0) return;
    void saveReflection({
      lessonId,
      body: payload.body,
      moods: payload.moods,
    }).catch((err: unknown) => {
      Sentry.captureException(err, {
        tags: { area: 'reflection', stage: 'save' },
        // `bodyPresent`, not `hasBody`: a key ending in `body` is on the scrubber's denylist.
        extra: { lessonId, bodyPresent: payload.body.length > 0, moodCount: payload.moods.length },
      });
    });
  };

  return (
    <Reflection
      lessonId={lessonId}
      onSave={handleSave}
      onDismiss={dismiss}
    />
  );
}
