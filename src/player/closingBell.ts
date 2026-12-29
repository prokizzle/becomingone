// The closing bell: one more chunk after the last spoken one, rung when the listener's switch in
// Settings is on. The kit composes it (findClosingBell, sessionBell, withClosingBell); this file
// binds it to the app's settings and its bundled sound.
import { type ClosingBell, type ClosingBellPreference, findClosingBell } from '@prokizzle/meditation-playback';
import type { ClosingBellSettings } from './playerSettings';

export interface FindBellDeps {
  settings: ClosingBellSettings;
  /** Whose switch to read: the device, since the template has no accounts. */
  listenerId: string;
  preference: Pick<ClosingBellPreference, 'load'>;
  /** The bell sound as a file URL the native players open. */
  localUri: () => Promise<string | null>;
}

/**
 * The `find` startSession passes to the kit's sessionBell: the bell while the switch is on, else
 * null. Undefined when the config disables the bell, so no session ever gets one.
 */
export function createFindBell(deps: FindBellDeps): (() => Promise<ClosingBell | null>) | undefined {
  const { settings, listenerId, preference, localUri } = deps;
  if (!settings.enabled) return undefined;
  return () =>
    findClosingBell({
      id: listenerId,
      isOn: (id) => preference.load(id),
      localUri,
      durationMs: settings.durationMs,
      defaultOn: settings.defaultOn,
    });
}
