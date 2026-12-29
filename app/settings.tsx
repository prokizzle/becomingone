import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { ReactNativeLegal } from 'react-native-legal';
import { RESET_BUTTON_LABEL, RESET_COPY, RESET_FAILED_COPY, resetDevice } from '../src/device/reset';
import { appPracticeLog } from '../src/practiceLog/appLog';
import { playerSettings } from '../src/player/playerSettings';
import { Settings } from '../src/screens/Settings';
import { closingBellSetting, SETTING_SAVE_FAILED_COPY } from '../src/settings/listenerSettings';
import { useDeviceSetting } from '../src/settings/useDeviceSetting';
import { clearCatalogCache, clearPlayback } from '../src/wiring';

function reportSaveFailed(error: unknown): void {
  console.warn('[settings] save_failed', error);
  Alert.alert(SETTING_SAVE_FAILED_COPY.title, SETTING_SAVE_FAILED_COPY.message);
}

/**
 * Settings: the closing bell (when the config offers it), Start fresh on this phone clears playback, the practice log and the catalog cache, then
 * returns to Today. It needs no backend. The licenses screen lists the open-source notices.
 */
export default function SettingsRoute() {
  const [resetting, setResetting] = useState(false);
  const bell = useDeviceSetting(closingBellSetting, playerSettings.closingBell.defaultOn, reportSaveFailed);

  const startFresh = async () => {
    setResetting(true);
    try {
      await resetDevice({
        clearPlayback,
        clearLog: () => appPracticeLog.clearAll(),
        clearCatalogCache,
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
        closingBell={
          playerSettings.closingBell.enabled
            ? { on: bell.value, onChange: bell.set, disabled: !bell.ready }
            : undefined
        }
        reset={{ label: RESET_BUTTON_LABEL, onReset: askToReset, disabled: resetting }}
      />
    </>
  );
}
