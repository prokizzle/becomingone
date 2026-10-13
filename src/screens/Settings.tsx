// Settings: Delete my data (BOI-42, with the Supabase backend) and the open-source licenses.
// Presentational: the route (app/settings.tsx) owns navigation and the deletion dialogs.

import React from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavBtn, OutlineButton, Screen, Serif } from '../theme/primitives';

interface SettingsProps {
  onBack: () => void;
  onOpenLicenses: () => void;
  /** Delete my data; absent where it is not available (the Firebase backend, until BOI-20). */
  deletion?: { label: string; onDelete: () => void; disabled?: boolean };
}

export function Settings({ onBack, onOpenLicenses, deletion }: SettingsProps) {
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ padding: 24, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24, gap: 24 }}
      >
        <NavBtn name="chevron.left" accessibilityLabel="Back" onPress={onBack} />
        <Serif italic={false}>Settings</Serif>
        {deletion ? (
          <OutlineButton onPress={deletion.disabled ? undefined : deletion.onDelete}>{deletion.label}</OutlineButton>
        ) : null}
        <OutlineButton onPress={onOpenLicenses}>Open-source licenses</OutlineButton>
      </ScrollView>
    </Screen>
  );
}
