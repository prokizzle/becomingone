// Registers the two React roots the native player hosts: the docked bar and the full player. Each
// is its own root, so each gets its own safe-area provider. Imported by index.ts before the router.
import type { ComponentType } from 'react';
import { AppRegistry } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FullPlayer } from './FullPlayer';
import { MiniPlayerBar } from './MiniPlayerBar';
import { PLAYER_BAR, PLAYER_FULL } from './viewNames';

function withSafeArea(View: ComponentType): ComponentType {
  return function PlayerRoot() {
    return (
      <SafeAreaProvider>
        <View />
      </SafeAreaProvider>
    );
  };
}

AppRegistry.registerComponent(PLAYER_BAR, () => withSafeArea(MiniPlayerBar));
AppRegistry.registerComponent(PLAYER_FULL, () => withSafeArea(FullPlayer));
