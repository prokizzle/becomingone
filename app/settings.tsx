import { router, Stack } from 'expo-router';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReactNativeLegal } from 'react-native-legal';
import { NavBtn, OutlineButton, Screen, Serif } from '../src/theme/primitives';

export default function SettingsRoute() {
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24, gap: 24 }}>
        <NavBtn name="chevron.left" accessibilityLabel="Back" onPress={() => router.back()} />
        <Serif italic={false}>Settings</Serif>
        <OutlineButton onPress={() => ReactNativeLegal.launchLicenseListScreen('Open-source licenses')}>
          Open-source licenses
        </OutlineButton>
      </ScrollView>
    </Screen>
  );
}
