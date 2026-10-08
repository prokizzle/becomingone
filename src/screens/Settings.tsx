// Settings — the account entry and the open-source licenses (BOI-33 added the Account row).
// Presentational: the route (app/settings.tsx) owns navigation.

import React from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavBtn, OutlineButton, Screen, Serif } from '../theme/primitives';

interface SettingsProps {
  onBack: () => void;
  onOpenAccount: () => void;
  onOpenLicenses: () => void;
}

export function Settings({ onBack, onOpenAccount, onOpenLicenses }: SettingsProps) {
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ padding: 24, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24, gap: 24 }}
      >
        <NavBtn name="chevron.left" accessibilityLabel="Back" onPress={onBack} />
        <Serif italic={false}>Settings</Serif>
        <OutlineButton onPress={onOpenAccount}>Account</OutlineButton>
        <OutlineButton onPress={onOpenLicenses}>Open-source licenses</OutlineButton>
      </ScrollView>
    </Screen>
  );
}
