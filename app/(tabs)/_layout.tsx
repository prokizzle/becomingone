import { MeditationPlayer } from '@prokizzle/expo-meditation-player';
import { Tabs, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import type { ColorValue } from 'react-native';
import { TAB_BAR_HEIGHT } from '../../src/navigation/tabBar';
import { INTER_FACE } from '../../src/theme/primitives';
import { BO } from '../../src/theme/tokens';
import type { IconName } from '../../src/theme/Icon';
import { Icon } from '../../src/theme/Icon';

interface TabIconProps {
  name: IconName;
  // expo-router's tabBarIcon hands us `color: ColorValue`; pass through.
  color: ColorValue;
  focused: boolean;
}

function tabIconColor(color: ColorValue): string {
  if (typeof color === 'string') return color;
  if (typeof color === 'number') {
    const rgb = (color >>> 8) & 0xFF_FF_FF;
    return `#${rgb.toString(16).padStart(6, '0')}`;
  }
  return BO.textTer;
}

function TabIcon({ name, color, focused }: TabIconProps) {
  return <Icon name={name} size={23} color={tabIconColor(color)} strokeWidth={focused ? 2 : 1.7} />;
}

export default function TabLayout() {
  // The mini player is native: src/player/useNativePlayerDock docks it above these tabs. On Android
  // the bar is lifted by the tab bar height while the tabs are on screen, and drops to the bottom on
  // a root Stack screen without them. Both calls are no-ops on iOS.
  useFocusEffect(
    useCallback(() => {
      MeditationPlayer.setBottomOffset(TAB_BAR_HEIGHT);
      return () => MeditationPlayer.setBottomOffset(0);
    }, []),
  );
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: BO.primary,
        tabBarInactiveTintColor: BO.textTer,
        tabBarStyle: {
          backgroundColor: BO.tabBarBg,
          borderTopWidth: 0.5,
          borderTopColor: BO.line,
          height: TAB_BAR_HEIGHT,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontFamily: INTER_FACE['600'],
          fontSize: 10.5,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: (props) => <TabIcon name="home" color={props.color} focused={props.focused} />,
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: 'Library',
          tabBarIcon: (props) => <TabIcon name="book" color={props.color} focused={props.focused} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          tabBarIcon: (props) => <TabIcon name="calendar" color={props.color} focused={props.focused} />,
        }}
      />
    </Tabs>
  );
}
