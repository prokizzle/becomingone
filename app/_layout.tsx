import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { useSessionLifecycle } from '../src/navigation/useSessionLifecycle';
import { BO } from '../src/theme/tokens';
import { AccountPlayedLessonIdsProvider } from '../src/firebase';
import { setPracticeLogStore } from '../src/practiceLog/store';
import { becomingOnePracticeLog } from '../src/practiceLog/becomingOneLog';

// Session history stays on this phone. Registered before any provider mounts, so the played set
// and the session record read and write it.
setPracticeLogStore(becomingOnePracticeLog);

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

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
    <SafeAreaProvider>
      <AccountPlayedLessonIdsProvider>
        <ThemeProvider value={WarmTheme}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: BO.bg } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="course/[id]" />
            <Stack.Screen name="player/[id]" options={{ presentation: 'modal' }} />
          </Stack>
        </ThemeProvider>
      </AccountPlayedLessonIdsProvider>
    </SafeAreaProvider>
  );
}

export default RootLayout;
