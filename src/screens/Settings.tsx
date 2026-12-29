// Settings: the default session length, the closing bell, Start fresh on this phone and the open-source licenses.
// Presentational: the route (app/settings.tsx) owns navigation, the stored settings and the reset dialog.

import React from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavBtn, OutlineButton, Sans, Screen, Serif } from '../theme/primitives';
import { BO } from '../theme/tokens';
import { DEFAULT_LENGTH_HINT, DEFAULT_LENGTH_LABEL } from '../player/sessionLengthCopy';

export const CLOSING_BELL_LABEL = 'Closing bell';
export const CLOSING_BELL_HINT = 'A bell rings once the last part of a meditation ends.';

interface SettingsProps {
  onBack: () => void;
  onOpenLicenses: () => void;
  /**
   * The default session length and its steps; left out when the config lists no lengths. A step
   * with no handler is at its end and shows locked.
   */
  sessionLength?: { label: string; spoken: string; onShorter?: () => void; onLonger?: () => void };
  /** The closing-bell switch; left out when the config turns the bell off. */
  closingBell?: { on: boolean; onChange: (on: boolean) => void; disabled?: boolean };
  /** Start fresh on this phone: clears playback, the practice log and the catalog cache. */
  reset?: { label: string; onReset: () => void; disabled?: boolean };
}

export function Settings({ onBack, onOpenLicenses, sessionLength, closingBell, reset }: SettingsProps) {
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ padding: 24, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24, gap: 24 }}
      >
        <NavBtn name="chevron.left" accessibilityLabel="Back" onPress={onBack} />
        <Serif italic={false}>Settings</Serif>
        {sessionLength ? (
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Sans weight="600">{DEFAULT_LENGTH_LABEL}</Sans>
              <Sans size={13.5} color={BO.textSec}>
                {DEFAULT_LENGTH_HINT}
              </Sans>
            </View>
            <NavBtn
              name="chevron.left"
              accessibilityLabel={`Shorter default length, now ${sessionLength.spoken}`}
              onPress={sessionLength.onShorter}
            />
            <Sans weight="600" style={styles.stepValue}>
              {sessionLength.label}
            </Sans>
            <NavBtn
              name="chevron.right"
              accessibilityLabel={`Longer default length, now ${sessionLength.spoken}`}
              onPress={sessionLength.onLonger}
            />
          </View>
        ) : null}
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
              // Android tints the thumb with the system accent unless told; iOS keeps its white thumb.
              thumbColor={BO.surface}
              ios_backgroundColor={BO.line}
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
  stepValue: { minWidth: 64, textAlign: 'center' },
});
