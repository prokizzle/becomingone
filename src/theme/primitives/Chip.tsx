// Theme filter pill used in scrollable rows.

import type { ReactNode } from 'react';
import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Pressable, StyleSheet, Text } from 'react-native';
import { BO } from '../tokens';
import { INTER_FACE } from '../interFace';

interface ChipProps {
  children: ReactNode;
  active?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  /** 'radio' for one choice of a group: its state is read as checked rather than selected. */
  role?: 'button' | 'radio';
  accessibilityLabel?: string;
  disabled?: boolean;
}

export function Chip({ children, active = false, onPress, style, role = 'button', accessibilityLabel, disabled }: ChipProps) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={role === 'radio' ? { checked: active, disabled } : { selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? BO.primary : 'transparent',
          borderColor: active ? 'transparent' : BO.line,
          opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
        },
        style,
      ]}
    >
      <Text style={[styles.chipLabel, { color: active ? '#fff' : BO.textSec }]}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderRadius: 999,
    borderWidth: 1.5,
    alignSelf: 'flex-start',
  },
  chipLabel: {
    fontFamily: INTER_FACE['600'],
    fontSize: 13.5,
  },
});
