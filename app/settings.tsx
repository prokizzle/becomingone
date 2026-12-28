import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { ReactNativeLegal } from 'react-native-legal';
import { STATIC_CATALOG_CACHE_KEY } from '../src/catalog/staticCatalogClient';
import { RESET_BUTTON_LABEL, RESET_COPY, RESET_FAILED_COPY, resetDevice } from '../src/device/reset';
import { forgetPlayback } from '../src/playback/forgetPlayback';
import { appPracticeLog } from '../src/practiceLog/appLog';
import { Settings } from '../src/screens/Settings';

/**
 * Settings: Start fresh on this phone clears playback, the practice log and the catalog cache, then
 * returns to Today. It needs no backend. The licenses screen lists the open-source notices.
 */
export default function SettingsRoute() {
  const [resetting, setResetting] = useState(false);

  const startFresh = async () => {
    setResetting(true);
    try {
      // Task 4 and Task 5 rewire the catalog and playback clears to the kit packages.
      await resetDevice({
        clearPlayback: () => forgetPlayback((event, error) => console.warn(`[reset] ${event}`, error)),
        clearLog: () => appPracticeLog.clearAll(),
        clearCatalogCache: () => AsyncStorage.removeItem(STATIC_CATALOG_CACHE_KEY),
      });
    } catch (err) {
      console.warn('[reset] clear_device_data_failed', err);
      Alert.alert(RESET_FAILED_COPY.title, RESET_FAILED_COPY.message);
      return;
    } finally {
      setResetting(false);
    }
    // No done dialog: landing on Today is the confirmation.
    router.replace('/');
  };

  const askToReset = () => {
    if (resetting) return;
    Alert.alert(RESET_COPY.title, RESET_COPY.message, [
      { text: 'Cancel', style: 'cancel' },
      { text: RESET_COPY.confirm, style: 'destructive', onPress: () => void startFresh() },
    ]);
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Settings
        onBack={() => router.back()}
        onOpenLicenses={() => ReactNativeLegal.launchLicenseListScreen('Open-source licenses')}
        reset={{ label: RESET_BUTTON_LABEL, onReset: askToReset, disabled: resetting }}
      />
    </>
  );
}
