import { router, Stack } from 'expo-router';
import { ReactNativeLegal } from 'react-native-legal';
import { Settings } from '../src/screens/Settings';

export default function SettingsRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Settings
        onBack={() => router.back()}
        // The same account surface as Home's account button (BOI-33).
        onOpenAccount={() => router.push('/account')}
        onOpenLicenses={() => ReactNativeLegal.launchLicenseListScreen('Open-source licenses')}
      />
    </>
  );
}
