// The listener settings Settings shows, as device settings over the kit's preference stores.
import { closingBellPreference, LISTENER_ID } from '../wiring';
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
