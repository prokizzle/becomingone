// Settings: Start fresh on this phone and the open-source licenses.
// Presentational: the route (app/settings.tsx) owns navigation and the reset dialog.

import React from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavBtn, OutlineButton, Screen, Serif } from '../theme/primitives';

interface SettingsProps {
  onBack: () => void;
  onOpenLicenses: () => void;
  /** Start fresh on this phone: clears playback, the practice log and the catalog cache. */
  reset?: { label: string; onReset: () => void; disabled?: boolean };
}

export function Settings({ onBack, onOpenLicenses, reset }: SettingsProps) {
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ padding: 24, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24, gap: 24 }}
      >
        <NavBtn name="chevron.left" accessibilityLabel="Back" onPress={onBack} />
        <Serif italic={false}>Settings</Serif>
        {reset ? <OutlineButton onPress={reset.disabled ? undefined : reset.onReset}>{reset.label}</OutlineButton> : null}
        <OutlineButton onPress={onOpenLicenses}>Open-source licenses</OutlineButton>
      </ScrollView>
    </Screen>
  );
}
