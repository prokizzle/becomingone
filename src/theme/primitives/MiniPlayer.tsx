// The docked bar's body: cover, title, time left and a play button. The native player hosts it
// above the tab bar (src/player/MiniPlayerBar.tsx feeds it from the playback store) and draws its
// progress line along the top.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import config from '../../../meditation.config';
import { Icon } from '../Icon';
import { INTER_FACE } from '../interFace';
import { BO, type CoverKind } from '../tokens';
import { Cover } from './Cover';

/** The bar's visible height above the home indicator; the native player docks it at this height. */
export const MINI_PLAYER_BAND = 56;

interface MiniPlayerProps {
  title: string;
  meta: string;
  /** A cover key from meditation.config.js; null or an unknown key paints the default cover. */
  coverKey?: CoverKind | null;
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  onPress?: () => void;
}

export function MiniPlayer({ title, meta, coverKey, isPlaying = true, onTogglePlay, onPress }: MiniPlayerProps) {
  return (
    <View style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Now playing: ${title}. ${meta}`}
        onPress={onPress}
        style={({ pressed }) => [styles.body, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Cover kind={coverKey ?? config.defaultCover} width={40} height={40} radius={9} />
        <View style={styles.text}>
          <Text numberOfLines={1} style={styles.title}>
            {title}
          </Text>
          <Text numberOfLines={1} style={styles.meta}>
            {meta}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        onPress={onTogglePlay}
        hitSlop={8}
        style={({ pressed }) => [styles.button, { opacity: pressed ? 0.78 : 1 }]}
      >
        <Icon name={isPlaying ? 'pause' : 'play'} size={16} color={BO.surface} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: MINI_PLAYER_BAND,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    backgroundColor: BO.surface,
  },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 0 },
  text: { flex: 1, minWidth: 0 },
  title: { fontFamily: INTER_FACE['600'], fontSize: 13.5, color: BO.text },
  meta: { fontFamily: BO.sans, fontSize: 11.5, color: BO.textSec, marginTop: 1 },
  button: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: BO.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
