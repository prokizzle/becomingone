import * as Sentry from '@sentry/react-native';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { useSessionLifecycle } from '../src/navigation/useSessionLifecycle';
import {
  SENTRY_SAMPLE_RATES,
  beforeBreadcrumb,
  beforeSendEvent,
  beforeSendTransactionEvent,
  buildSentryIntegrations,
} from '../src/observability/sentry';
import { BO } from '../src/theme/tokens';
import { AccountPlayedLessonIdsProvider } from '../src/firebase';

Sentry.init({
  dsn: 'https://0bcea4f7a903c27a2261a5524ffeadd2@o4510173636919296.ingest.us.sentry.io/4511543041130496',
  // Traces at 5%, profiling off, replay off in both modes (BOI-25); SENTRY_SAMPLE_RATES says why.
  ...SENTRY_SAMPLE_RATES,
  // A reflection is private writing: never attach a screenshot or the view hierarchy to an event.
  attachScreenshot: false,
  attachViewHierarchy: false,
  sendDefaultPii: false,
  integrations: (defaults) => buildSentryIntegrations(defaults),
  // Every breadcrumb, event and transaction is scrubbed of content first (BOI-25): PostgREST
  // `details` and `hint`, and any key on the denylist in src/observability/sentryScrub.ts.
  beforeBreadcrumb,
  beforeSend(event) {
    return beforeSendEvent(event);
  },
  // Transactions skip beforeSend; at a 5% trace rate some are sent, so they are scrubbed too.
  beforeSendTransaction(event) {
    return beforeSendTransactionEvent(event);
  },
  // Disable in local dev; all events go to Sentry production project.
  enabled: !__DEV__,
});

// One-shot wiring check — confirms the SDK actually reached Sentry. The
// breadcrumb tagged with the build number makes it obvious in the UI which
// install fired it. Remove once we see events landing reliably.
Sentry.captureMessage('app-launch', {
  level: 'info',
  tags: { area: 'startup' },
});

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

// Places onboarding beneath the matched route in the Stack history. It does NOT decide where launch
// goes: `/` matches (tabs)/index, and the onboarding gate in app/(tabs)/_layout.tsx redirects a
// fresh install to onboarding (BOI-33).
export const unstable_settings = {
  initialRouteName: 'onboarding',
};

// Swallow rejections — preventAutoHideAsync rejects on a second call during
// Fast Refresh, which would otherwise surface as an unhandled promise warning.
SplashScreen.preventAutoHideAsync().catch(() => {});

// Force the warm earth theme on top of expo-router's defaults so the
// background stays cream instead of flashing to white between screens.
const WarmTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: BO.bg,
    card: BO.surface,
    text: BO.text,
    primary: BO.primary,
    border: BO.line,
  },
};

function RootLayout() {
  useSessionLifecycle();
  const [loaded, error] = useFonts({
    Lora: require('../assets/fonts/Lora-Regular.ttf'),
    LoraItalic: require('../assets/fonts/Lora-Italic.ttf'),
    Inter: require('../assets/fonts/Inter-Regular.otf'),
    'Inter-Medium': require('../assets/fonts/Inter-Medium.otf'),
    'Inter-SemiBold': require('../assets/fonts/Inter-SemiBold.otf'),
    'Inter-Bold': require('../assets/fonts/Inter-Bold.otf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);


  if (!loaded) {
    return null;
  }

  return (
    <Sentry.TouchEventBoundary>
      <SafeAreaProvider>
        {/* The played set follows the signed-in account: sign-in, sign-out, merge (BOI-33). */}
        <AccountPlayedLessonIdsProvider>
        <ThemeProvider value={WarmTheme}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: BO.bg } }}>
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="course/[id]" />
            <Stack.Screen name="player/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen
              name="reflection/[lessonId]"
              options={{
                presentation: 'transparentModal',
                animation: 'fade',
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen name="dialogue/[partId]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="account" options={{ presentation: 'modal' }} />
            <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
          </Stack>
        </ThemeProvider>
        </AccountPlayedLessonIdsProvider>
      </SafeAreaProvider>
    </Sentry.TouchEventBoundary>
  );
}

export default Sentry.wrap(RootLayout);
