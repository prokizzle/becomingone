// Top nav row of the History tab: settings on the left.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { NavBtn } from '../../theme/primitives';

interface HistoryNavProps {
  onOpenSettings?: () => void;
}

export function HistoryNav({ onOpenSettings }: HistoryNavProps) {
  return (
    <View style={styles.nav}>
      <NavBtn name="gear" onPress={onOpenSettings} accessibilityLabel="Settings" />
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
