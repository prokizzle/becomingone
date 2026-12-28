// Mounts the native player's bar and full player at most once. A session start and the dock hook
// both ask for the bar; a second mount while one is shown would present it again.
// The mount passes no bottomOffset on purpose. The kit applies an offset passed at mount, and a
// lesson can start on a screen with no tab bar (a course page). The tabs layout sets the offset on
// focus and clears it on blur; a mount without one keeps whatever the tabs last set.
import { MeditationPlayer, type PlayerMountProps } from '@prokizzle/expo-meditation-player';
import { PLAYER_BAR, PLAYER_FULL } from './viewNames';

export interface PlayerDock {
  /** Docks the bar; resolves once it shows. A mount already shown or in flight is shared. */
  mount(): Promise<void>;
  /** Takes the bar and the full player off screen. */
  dismiss(): void;
}

interface NativePlayer {
  mount(props: PlayerMountProps): Promise<void>;
  dismiss(): void;
}

export function createPlayerDock(player: NativePlayer): PlayerDock {
  let mounting: Promise<void> | null = null;
  return {
    mount() {
      if (!mounting) {
        mounting = player.mount({ barComponent: PLAYER_BAR, playerComponent: PLAYER_FULL }).catch((err: unknown) => {
          mounting = null;
          throw err;
        });
      }
      return mounting;
    },
    dismiss() {
      mounting = null;
      player.dismiss();
    },
  };
}

/** The app's one dock over the native player. */
export const playerDock: PlayerDock = createPlayerDock(MeditationPlayer);
