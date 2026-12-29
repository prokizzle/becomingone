// The player's settings from meditation.config.js, with the kit's defaults filled in. A value the
// kit cannot use fails here, when the app loads, with the config key that is wrong.
import { CLOSING_BELL_MS } from '@prokizzle/meditation-catalog';
import { CLOSING_BELL_DEFAULT_ON } from '@prokizzle/meditation-playback';
import config from '../../meditation.config';
import type { MeditationConfig } from '../config/types';

export interface ClosingBellSettings {
  /** False: no bell rings and Settings shows no switch for it. */
  enabled: boolean;
  /** Whether the bell rings before the listener chooses. */
  defaultOn: boolean;
  /** The bell file's length. */
  durationMs: number;
}

export interface PlayerSettings {
  closingBell: ClosingBellSettings;
}

function closingBellSettings(bell: NonNullable<MeditationConfig['player']>['closingBell']): ClosingBellSettings {
  const durationMs = bell?.durationMs ?? CLOSING_BELL_MS;
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    throw new Error(`meditation.config.js: player.closingBell.durationMs must be a positive number, got ${durationMs}`);
  }
  return {
    enabled: bell?.enabled ?? true,
    defaultOn: bell?.defaultOn ?? CLOSING_BELL_DEFAULT_ON,
    durationMs,
  };
}

export function resolvePlayerSettings(player: MeditationConfig['player']): PlayerSettings {
  return { closingBell: closingBellSettings(player?.closingBell) };
}

export const playerSettings: PlayerSettings = resolvePlayerSettings(config.player);
