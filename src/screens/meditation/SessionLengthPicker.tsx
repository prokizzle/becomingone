// The session-length choices on a meditation's page: one radio group of chips, the recording's
// own length first. Presentational: the route builds the options and keeps the choice.

import type { SessionLengthOption } from '@prokizzle/meditation-playback';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SESSION_LENGTH_HEADING, SESSION_LENGTH_HINT } from '../../player/sessionLengthCopy';
import { Chip, Sans } from '../../theme/primitives';
import { BO } from '../../theme/tokens';

export interface SessionLengthPickerProps {
  options: readonly SessionLengthOption[];
  selected: number | null;
  onSelect: (minutes: number | null) => void;
  /** Locked while the session plays: a reopen keeps the length it started at. */
  disabled?: boolean;
}

export function SessionLengthPicker({ options, selected, onSelect, disabled }: SessionLengthPickerProps) {
  return (
    <View style={styles.block}>
      <Sans weight="600">{SESSION_LENGTH_HEADING}</Sans>
      <Sans size={13.5} color={BO.textSec}>
        {SESSION_LENGTH_HINT}
      </Sans>
      <View accessibilityRole="radiogroup" accessibilityLabel={SESSION_LENGTH_HEADING} style={styles.chips}>
        {options.map((option) => (
          <Chip
            key={option.minutes ?? 'recorded'}
            role="radio"
            active={option.minutes === selected}
            accessibilityLabel={option.accessibilityLabel}
            disabled={disabled}
            onPress={() => onSelect(option.minutes)}
          >
            {option.label}
          </Chip>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
});
