// The player's settings from meditation.config.js, with the kit's defaults filled in. A value the
// kit cannot use fails here, when the app loads, with the config key that is wrong.
import { CLOSING_BELL_MS } from '@prokizzle/meditation-catalog';
import { CLOSING_BELL_DEFAULT_ON, MAX_SESSION_MINUTES } from '@prokizzle/meditation-playback';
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
  /** The standard session lengths, ascending; empty offers none. */
  sessionMinutes: readonly number[];
  closingBell: ClosingBellSettings;
}

function sessionMinutesSetting(minutes: readonly number[] | undefined): readonly number[] {
  const list = minutes ?? [];
  list.forEach((m, i) => {
    const whole = Number.isInteger(m) && m >= 1 && m <= MAX_SESSION_MINUTES;
    if (!whole || (i > 0 && m <= list[i - 1])) {
      throw new Error(
        `meditation.config.js: player.sessionMinutes must be whole minutes from 1 to ${MAX_SESSION_MINUTES}, ascending; got ${JSON.stringify(list)}`,
      );
    }
  });
  return [...list];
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
  return {
    sessionMinutes: sessionMinutesSetting(player?.sessionMinutes),
    closingBell: closingBellSettings(player?.closingBell),
  };
}

export const playerSettings: PlayerSettings = resolvePlayerSettings(config.player);
