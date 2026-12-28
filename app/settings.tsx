import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { ReactNativeLegal } from 'react-native-legal';
import { BECOMINGONE_RESET_COPY, confirmReset, resetBecomingOneDevice } from '../src/account/becomingOneReset';
import { forgetPlayback } from '../src/playback/forgetPlayback';
import { becomingOnePracticeLog } from '../src/practiceLog/becomingOneLog';
import { Settings } from '../src/screens/Settings';

/**
 * Settings: Start fresh on this phone clears the practice log and the playback positions, then
 * returns to Today. It needs no backend. The licenses screen lists the open-source notices.
 */
export default function SettingsRoute() {
  const [resetting, setResetting] = useState(false);

  const askToReset = () => {
    if (resetting) return;
    confirmReset({
      alert: Alert.alert,
      copy: BECOMINGONE_RESET_COPY,
      run: async () => {
        setResetting(true);
        try {
          await resetBecomingOneDevice({
            clearLog: () => becomingOnePracticeLog.clearAll(),
            forgetPlayback: () => forgetPlayback((event, error) => console.warn(`[reset] ${event}`, error)),
          });
        } catch (err) {
          console.warn('[reset] clear_device_data_failed', err);
          throw err;
        } finally {
          setResetting(false);
        }
      },
      onFinished: (ok) => {
        if (ok) router.replace('/');
      },
    });
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Settings
        onBack={() => router.back()}
        onOpenLicenses={() => ReactNativeLegal.launchLicenseListScreen('Open-source licenses')}
        reset={{ label: BECOMINGONE_RESET_COPY.button, onReset: askToReset, disabled: resetting }}
      />
    </>
  );
}
