// Settings: the closing bell, Start fresh on this phone and the open-source licenses.
// Presentational: the route (app/settings.tsx) owns navigation, the stored settings and the reset dialog.

import React from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavBtn, OutlineButton, Sans, Screen, Serif } from '../theme/primitives';
import { BO } from '../theme/tokens';

export const CLOSING_BELL_LABEL = 'Closing bell';
export const CLOSING_BELL_HINT = 'A bell rings once the last part of a meditation ends.';

interface SettingsProps {
  onBack: () => void;
  onOpenLicenses: () => void;
  /** The closing-bell switch; left out when the config turns the bell off. */
  closingBell?: { on: boolean; onChange: (on: boolean) => void; disabled?: boolean };
  /** Start fresh on this phone: clears playback, the practice log and the catalog cache. */
  reset?: { label: string; onReset: () => void; disabled?: boolean };
}

export function Settings({ onBack, onOpenLicenses, closingBell, reset }: SettingsProps) {
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ padding: 24, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24, gap: 24 }}
      >
        <NavBtn name="chevron.left" accessibilityLabel="Back" onPress={onBack} />
        <Serif italic={false}>Settings</Serif>
        {closingBell ? (
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Sans weight="600">{CLOSING_BELL_LABEL}</Sans>
              <Sans size={13.5} color={BO.textSec}>
                {CLOSING_BELL_HINT}
              </Sans>
            </View>
            <Switch
              accessibilityLabel={CLOSING_BELL_LABEL}
              value={closingBell.on}
              onValueChange={closingBell.onChange}
              disabled={closingBell.disabled}
              trackColor={{ true: BO.primary, false: BO.line }}
            />
          </View>
        ) : null}
        {reset ? <OutlineButton onPress={reset.disabled ? undefined : reset.onReset}>{reset.label}</OutlineButton> : null}
        <OutlineButton onPress={onOpenLicenses}>Open-source licenses</OutlineButton>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  rowText: { flex: 1, gap: 2 },
});
