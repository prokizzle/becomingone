// 6 · Sign in — Continue with Apple / email + explore-first escape
// Ported from bo-onboarding.jsx::OnbAuth.

import React from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BO } from '../../theme/tokens';
import { OutlineButton, Sans, Screen, Serif } from '../../theme/primitives';
import { Icon } from '../../theme/Icon';
import { AppleSignInButton } from '../account/AppleSignInButton';
import { anonymousRetentionNote } from '../../privacy/anonymousRetention';
import { USE_SUPABASE } from '../../supabase/config';

interface AuthProps {
  onApple: () => void;
  onGoogle: () => void;
  onExplore: () => void;
  onBack: () => void;
}

export function Auth({ onApple, onGoogle, onExplore, onBack }: AuthProps) {
  const insets = useSafeAreaInsets();

  return (
    <Screen>
      <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.backRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={onBack}
            hitSlop={8}
            style={({ pressed }) => [
              { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Icon name="chevron.left" size={20} color={BO.textSec} strokeWidth={1.7} />
          </Pressable>
        </View>

        <View style={styles.header}>
          <Image source={require('../../../assets/images/icon.png')} style={styles.icon} />
          <Serif size={27} weight="500" style={{ marginTop: 20, lineHeight: 33, textAlign: 'center' }}>
            Keep your practice{'\n'}with you.
          </Serif>
          <Sans size={14.5} color={BO.textSec} style={{ marginTop: 12, paddingHorizontal: 4, textAlign: 'center' }}>
            Save your progress, reflections, and the parts you meet — across every device.
          </Sans>
        </View>

        <View style={{ flex: 1 }} />

        <View style={styles.ctas}>
          {/* Sign in with Apple is iOS-only (expo-apple-authentication). */}
          {Platform.OS === 'ios' ? <AppleSignInButton onPress={onApple} /> : null}

          <OutlineButton onPress={onGoogle}>Continue with Google</OutlineButton>

          <Pressable accessibilityRole="link" onPress={onExplore}>
            <Text style={styles.explore}>Maybe later — explore first</Text>
          </Pressable>

          {anonymousRetentionNote(USE_SUPABASE) ? (
            // BOI-32: "explore first" keeps an anonymous account, which the shared project's
            // 12-month sweep covers only on Supabase.
            <Text style={styles.terms}>{anonymousRetentionNote(USE_SUPABASE)}</Text>
          ) : null}

          <Text style={styles.terms}>
            By continuing you agree to our Terms. Our Privacy Policy explains how we use your data.
          </Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backRow: { paddingHorizontal: 16, flexDirection: 'row' },
  header: { paddingHorizontal: 26, paddingTop: 12, alignItems: 'center' },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 16,
    shadowColor: 'rgba(41,31,25,0.18)',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 22,
    elevation: 6,
  },
  ctas: { paddingHorizontal: 22, gap: 11 },
  explore: {
    textAlign: 'center',
    paddingTop: 10,
    fontFamily: BO.sans,
    fontSize: 14,
    fontWeight: '500',
    color: BO.textTer,
  },
  terms: {
    textAlign: 'center',
    fontFamily: BO.sans,
    fontSize: 11.5,
    lineHeight: 17,
    color: BO.textTer,
    marginTop: 4,
    paddingHorizontal: 14,
  },
});
