// "Continue with Apple" — the dark pill with Apple's mark, shared by onboarding's sign-in step and
// the account screen (BOI-33). Callers render it on iOS only (expo-apple-authentication).

import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BO } from '../../theme/tokens';

interface AppleSignInButtonProps {
  onPress: () => void;
}

export function AppleSignInButton({ onPress }: AppleSignInButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Continue with Apple"
      onPress={onPress}
      style={({ pressed }) => [styles.appleBtn, { opacity: pressed ? 0.86 : 1 }]}
    >
      <Svg width={18} height={18} viewBox="0 0 18 18">
        <Path
          fill="#fff"
          d="M12.6 9.6c0-1.9 1.5-2.8 1.6-2.9-.9-1.3-2.2-1.4-2.7-1.5-1.1-.1-2.2.7-2.8.7-.6 0-1.5-.7-2.4-.6-1.2 0-2.4.7-3 1.8-1.3 2.2-.3 5.5.9 7.3.6.9 1.3 1.9 2.2 1.8.9 0 1.2-.6 2.3-.6 1.1 0 1.3.6 2.3.6 1 0 1.6-.9 2.2-1.8.7-1 1-2 1-2-.1 0-1.9-.7-1.9-2.6zM10.9 4.1c.5-.6.8-1.4.7-2.3-.7 0-1.6.5-2.1 1.1-.5.5-.9 1.4-.7 2.2.8.1 1.6-.4 2.1-1z"
        />
      </Svg>
      <Text style={styles.appleLabel}>Continue with Apple</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  appleBtn: {
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 14,
    backgroundColor: BO.text,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  appleLabel: {
    color: '#fff',
    fontFamily: BO.sans,
    fontSize: 16.5,
    fontWeight: '600',
  },
});
