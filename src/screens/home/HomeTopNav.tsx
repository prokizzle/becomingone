// Settings + Account top-nav row at the top of the Home / Today tab.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { NavBtn } from '../../theme/primitives';

interface HomeTopNavProps {
  onOpenSettings?: () => void;
}

/** Settings only: BecomingOne is anonymous-only (BOI-42), so there is no account screen to open. */
export function HomeTopNav({ onOpenSettings }: HomeTopNavProps) {
  return (
    <View style={styles.nav}>
      <NavBtn name="gear" onPress={onOpenSettings} accessibilityLabel="Settings" />
      <View style={{ flex: 1 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 6,
    minHeight: 48,
  },
});
