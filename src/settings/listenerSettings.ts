// The listener settings Settings shows, as device settings over the kit's preference stores.
import { Alert } from 'react-native';
import { closingBellPreference, LISTENER_ID, sessionLengthPreference } from '../wiring';
import type { DeviceSettingStore } from './useDeviceSetting';

export const SETTING_SAVE_FAILED_COPY = {
  title: 'Couldn’t save this setting',
  message: 'Your phone kept the one before. Try again.',
} as const;

/** The closing-bell switch for this phone's listener. */
export const closingBellSetting: DeviceSettingStore<boolean> = {
  load: () => closingBellPreference.load(LISTENER_ID),
  save: (on) => closingBellPreference.save(LISTENER_ID, on),
};

/** The listener's default session length for this phone; null plays each recording as it is. */
export const sessionLengthSetting: DeviceSettingStore<number | null> = {
  load: () => sessionLengthPreference.load(LISTENER_ID),
  save: (minutes) => sessionLengthPreference.save(LISTENER_ID, minutes),
};

/** A setting that did not save: logged, and the listener told; the setting went back already. */
export function reportSettingSaveFailed(error: unknown): void {
  console.warn('[settings] save_failed', error);
  Alert.alert(SETTING_SAVE_FAILED_COPY.title, SETTING_SAVE_FAILED_COPY.message);
}
