import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { ReactNativeLegal } from 'react-native-legal';
import { RESET_BUTTON_LABEL, RESET_COPY, RESET_FAILED_COPY, resetDevice } from '../src/device/reset';
import { appPracticeLog } from '../src/practiceLog/appLog';
import { playerSettings } from '../src/player/playerSettings';
import { Settings } from '../src/screens/Settings';
import { stepSessionDefault } from '@prokizzle/meditation-playback';
import { defaultLengthLabel, defaultLengthSpoken } from '../src/player/sessionLengthCopy';
import { closingBellSetting, reportSettingSaveFailed, sessionLengthSetting } from '../src/settings/listenerSettings';
import { type DeviceSetting, useDeviceSetting } from '../src/settings/useDeviceSetting';
import { clearCatalogCache, clearPlayback } from '../src/wiring';


const STANDARD_MINUTES = playerSettings.sessionMinutes;

/** The default-length stepper: each step saves at once; a step past either end is offered as locked. */
function sessionLengthRow(length: DeviceSetting<number | null>) {
  if (STANDARD_MINUTES.length === 0) return undefined;
  const step = (direction: -1 | 1) => {
    const next = stepSessionDefault(length.value, direction, STANDARD_MINUTES);
    return length.ready && next !== length.value ? () => length.set(next) : undefined;
  };
  return {
    label: defaultLengthLabel(length.value),
    spoken: defaultLengthSpoken(length.value),
    onShorter: step(-1),
    onLonger: step(1),
  };
}

/**
 * Settings: the default session length (when the config lists lengths), the closing bell (when the config offers it), Start fresh on this phone clears playback, the practice log and the catalog cache, then
 * returns to Today. It needs no backend. The licenses screen lists the open-source notices.
 */
export default function SettingsRoute() {
  const [resetting, setResetting] = useState(false);
  const length = useDeviceSetting(sessionLengthSetting, null, reportSettingSaveFailed);
  const bell = useDeviceSetting(closingBellSetting, playerSettings.closingBell.defaultOn, reportSettingSaveFailed);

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
        sessionLength={sessionLengthRow(length)}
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
