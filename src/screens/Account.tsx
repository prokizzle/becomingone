// Account — sign in from anywhere in the app, see the linked provider, sign out (BOI-33).
// Presentational: the route (app/account.tsx) owns auth, navigation and alerts.

import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { providerLabel, type AccountState } from '../account/accountState';
import { NavBtn, OutlineButton, Sans, Screen, Serif } from '../theme/primitives';
import { BO } from '../theme/tokens';
import { AppleSignInButton } from './account/AppleSignInButton';

interface AccountProps {
  account: AccountState;
  /** A sign-in or sign-out is running; presses are ignored by the route meanwhile. */
  busy: boolean;
  /** Sign in with Apple is iOS-only (expo-apple-authentication). */
  showApple: boolean;
  /** The anonymous-account retention rule (BOI-32), or null where it does not apply. */
  retentionNote: string | null;
  /** What signing in does with this device's history, which differs by backend (signInPrompt.ts). */
  signInPrompt: string;
  onApple: () => void;
  onGoogle: () => void;
  onSignOut: () => void;
  /** Starts an anonymous session again, when starting one failed (no-session). */
  onRetry: () => void;
  onClose: () => void;
}

export function Account({
  account,
  busy,
  showApple,
  retentionNote,
  signInPrompt,
  onApple,
  onGoogle,
  onSignOut,
  onRetry,
  onClose,
}: AccountProps) {
  const signInButtons = (
    <>
      {showApple ? <AppleSignInButton onPress={onApple} /> : null}
      <OutlineButton onPress={onGoogle}>Continue with Google</OutlineButton>
    </>
  );
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}
      >
        <NavBtn name="chevron.down" accessibilityLabel="Close" onPress={onClose} />
        <Serif italic={false}>Account</Serif>
        {account.kind === 'loading' ? <Sans color={BO.textSec}>Checking your account…</Sans> : null}
        {account.kind === 'no-session' ? (
          <View style={styles.section}>
            <Sans color={BO.textSec}>
              We couldn’t connect to start your session. Check your connection and try again, or sign in.
            </Sans>
            <OutlineButton onPress={onRetry}>Try again</OutlineButton>
            {signInButtons}
          </View>
        ) : null}
        {account.kind === 'anonymous' ? (
          <View style={styles.section}>
            <Sans color={BO.textSec}>{signInPrompt}</Sans>
            {signInButtons}
            {retentionNote ? <Text style={styles.note}>{retentionNote}</Text> : null}
          </View>
        ) : null}
        {account.kind === 'linked' ? (
          <View style={styles.section}>
            <Sans weight="600">{`Signed in with ${providerLabel(account.provider)}`}</Sans>
            <Sans color={BO.textSec}>Your reflections and progress are saved to this account.</Sans>
            <OutlineButton onPress={onSignOut}>Sign out</OutlineButton>
          </View>
        ) : null}
        {busy ? <Sans color={BO.textTer}>One moment…</Sans> : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24, gap: 24 },
  section: { gap: 12 },
  note: {
    fontFamily: BO.sans,
    fontSize: 11.5,
    lineHeight: 17,
    color: BO.textTer,
  },
});
