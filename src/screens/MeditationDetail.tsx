// A meditation's page before it plays: its cover, title and mantra, the session-length picker and
// Begin. Presentational: the route (app/meditation/[id].tsx) reads the catalog, keeps the chosen
// length and starts the session.

import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Cover, Eyebrow, MINI_PLAYER_BAND, NavBtn, PrimaryButton, Sans, Screen, Serif } from '../theme/primitives';
import { BO, type CoverKind } from '../theme/tokens';
import { SessionLengthPicker, type SessionLengthPickerProps } from './meditation/SessionLengthPicker';

export const BEGIN_LABEL = 'Begin';

export interface MeditationDetailData {
  title: string;
  eyebrow: string;
  durationLabel: string;
  mantra?: string;
  coverKind: CoverKind;
}

interface MeditationDetailProps {
  /** Undefined while the catalog loads: the page shows its frame and a locked Begin. */
  meditation?: MeditationDetailData;
  /** The length picker; shown only when there is more than the recording's own length to pick. */
  lengths?: SessionLengthPickerProps;
  onBack: () => void;
  onBegin?: () => void;
  /** The native mini player docks over the bottom of the page; the scroll view keeps room for it. */
  miniPlayerVisible?: boolean;
}

export function MeditationDetail({
  meditation,
  lengths,
  onBack,
  onBegin,
  miniPlayerVisible = false,
}: MeditationDetailProps) {
  const insets = useSafeAreaInsets();
  const bottomPad = insets.bottom + 24 + (miniPlayerVisible ? MINI_PLAYER_BAND : 0);
  const showPicker = lengths !== undefined && lengths.options.length > 1;
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ padding: 24, paddingTop: insets.top + 16, paddingBottom: bottomPad, gap: 24 }}
      >
        <NavBtn name="chevron.left" accessibilityLabel="Back" onPress={onBack} />
        <Cover kind={meditation?.coverKind} height={200} radius={18} />
        {meditation ? (
          <View style={styles.titleBlock}>
            <Eyebrow>{meditation.eyebrow}</Eyebrow>
            <Serif italic={false}>{meditation.title}</Serif>
            <Sans color={BO.textSec}>{meditation.durationLabel}</Sans>
            {meditation.mantra ? (
              <Sans color={BO.textSec} style={styles.mantra}>
                {meditation.mantra}
              </Sans>
            ) : null}
          </View>
        ) : null}
        {showPicker ? <SessionLengthPicker {...lengths} /> : null}
        <PrimaryButton icon="play" onPress={meditation ? onBegin : undefined}>
          {BEGIN_LABEL}
        </PrimaryButton>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleBlock: { gap: 6 },
  mantra: { fontStyle: 'italic' },
});
