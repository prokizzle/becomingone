// Drag-to-seek scrubber + time labels.
//
// Owns its own PanResponder so the parent screen doesn't have to thread
// drag state through React. The track's children take no touches, so a grab
// on the thumb still reports a track-relative x, and the hit area overhangs the
// track by half a thumb so the thumb can be grabbed at either end. A drag stays
// open to an enclosing ScrollView until it locks as horizontal (a vertical flick
// on the scrubber still scrolls the page and never seeks); once locked it keeps
// its gesture and tells the screen, so the screen can stop scrolling.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  LayoutChangeEvent} from 'react-native';
import {
  PanResponder,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BO } from '../../theme/tokens';
import { clampProgress, formatClock } from '@prokizzle/meditation-playback';
import {
  isHorizontalScrub,
  scrubberAccessibilityText,
  scrubEndAction,
  scrubEndTarget,
  scrubFraction,
  scrubStartFraction,
  scrubTrackWidth,
} from './scrubberMath';

interface ScrubberProps {
  appearance?: { accent: string; track: string; text: string; font: string };
  /** Live position from the audio engine (0..1). Used when the user isn't dragging. */
  livePosition: number;
  /** Total session duration in seconds — used to render the time labels. */
  totalSeconds: number;
  /** Pass `undefined` to disable drag-to-seek. */
  onSeek?: (fraction: number) => void;
  /** Told when a drag starts and ends, so an enclosing ScrollView can stop scrolling meanwhile. */
  onScrubbingChange?: (scrubbing: boolean) => void;
}

const SCRUB_THUMB_SIZE = 15;
/** How far the hit area reaches past each end of the track: half a thumb. */
const HIT_INSET = SCRUB_THUMB_SIZE / 2;

export function Scrubber({ livePosition, totalSeconds, onSeek, onScrubbingChange, appearance = { accent: BO.primary, track: BO.surfaceSunk, text: BO.textTer, font: BO.sans } }: ScrubberProps) {
  const [dragFraction, setDragFraction] = useState<number | null>(null);
  const dragFractionRef = useRef<number | null>(null);
  const trackWidthRef = useRef(0);
  /** Where the current gesture touched down, or null when it can not seek (no layout yet). */
  const dragStartFractionRef = useRef<number | null>(null);
  /** True once the current gesture locked as a horizontal scrub. */
  const lockedRef = useRef(false);
  // Keep the latest onSeek without re-creating the PanResponder closure.
  const onSeekRef = useRef(onSeek);
  onSeekRef.current = onSeek;
  const onScrubbingChangeRef = useRef(onScrubbingChange);
  onScrubbingChangeRef.current = onScrubbingChange;
  const scrubbingRef = useRef(false);
  const seekEnabled = Boolean(onSeek);

  const setScrubbing = (next: boolean) => {
    if (scrubbingRef.current === next) return;
    scrubbingRef.current = next;
    onScrubbingChangeRef.current?.(next);
  };

  // A drag cut short by unmounting (the player closing) must not leave the screen unscrollable.
  useEffect(() => () => {
    if (scrubbingRef.current) onScrubbingChangeRef.current?.(false);
  }, []);

  const updateDrag = (next: number | null) => {
    dragFractionRef.current = next;
    setDragFraction(next);
  };

  const onScrubLayout = (e: LayoutChangeEvent) => {
    trackWidthRef.current = scrubTrackWidth(e.nativeEvent.layout.width, HIT_INSET);
  };

  // Ends a gesture: a locked scrub seeks to the finger (also when the system cancels it), a tap
  // seeks to where it touched, and anything else (a page scroll) is dropped without a seek.
  const endGesture = (cause: 'release' | 'terminate', gesture: { dx: number; dy: number }) => {
    const action = scrubEndAction({ locked: lockedRef.current, dx: gesture.dx, dy: gesture.dy, cause });
    const target = scrubEndTarget(action, { drag: dragFractionRef.current, start: dragStartFractionRef.current });
    lockedRef.current = false;
    dragStartFractionRef.current = null;
    updateDrag(null);
    setScrubbing(false);
    if (seekEnabled && target != null) onSeekRef.current?.(target);
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => seekEnabled,
        onMoveShouldSetPanResponder: () => seekEnabled,
        // Until the drag locks as horizontal, a ScrollView asking for the gesture gets it (a
        // vertical flick scrolls the page); once locked, the scrub keeps it.
        onPanResponderTerminationRequest: () => !lockedRef.current,
        // Lets Android's native ScrollView still intercept a vertical drag before the lock.
        onShouldBlockNativeResponder: () => false,
        onPanResponderGrant: (evt) => {
          lockedRef.current = false;
          // locationX is relative to the hit area: the track's children ignore touches.
          dragStartFractionRef.current = seekEnabled
            ? scrubStartFraction(evt.nativeEvent.locationX, trackWidthRef.current, HIT_INSET)
            : null;
        },
        onPanResponderMove: (_evt, gesture) => {
          const start = dragStartFractionRef.current;
          if (!seekEnabled || start === null) return;
          if (!isHorizontalScrub(lockedRef.current, gesture.dx, gesture.dy)) return;
          if (!lockedRef.current) {
            lockedRef.current = true;
            setScrubbing(true);
          }
          const next = scrubFraction(start, gesture.dx, trackWidthRef.current);
          if (next !== null) updateDrag(next);
        },
        onPanResponderRelease: (_evt, gesture) => endGesture('release', gesture),
        onPanResponderTerminate: (_evt, gesture) => endGesture('terminate', gesture),
      }),
    // biome-ignore lint/correctness/useExhaustiveDependencies: endGesture reads only refs and stable setters.
    [seekEnabled],
  );

  const progress = dragFraction ?? livePosition;
  const elapsedSeconds = Math.round(progress * totalSeconds);
  const remaining = Math.max(0, totalSeconds - elapsedSeconds);

  return (
    <View style={styles.scrubberWrap}>
      <View
        style={styles.scrubHitArea}
        onLayout={onScrubLayout}
        {...panResponder.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Session progress"
        accessibilityState={{ disabled: !seekEnabled }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (onSeek && totalSeconds > 0) onSeek(clampProgress(livePosition + (nativeEvent.actionName === 'increment' ? 15 : -15) / totalSeconds));
        }}
        accessibilityValue={{
          min: 0,
          max: totalSeconds,
          now: elapsedSeconds,
          text: scrubberAccessibilityText(elapsedSeconds, totalSeconds),
        }}
      >
        <View pointerEvents="none" style={[styles.scrubTrack, { backgroundColor: appearance.track }]}>
          <View style={[styles.scrubFill, { width: `${progress * 100}%`, backgroundColor: appearance.accent }]} />
          <View
            style={[
              styles.scrubThumb,
              {
                left: `${progress * 100}%`, borderColor: appearance.accent,
                transform: [{ scale: dragFraction == null ? 1 : 1.25 }],
              },
            ]}
          />
        </View>
      </View>
      <View style={styles.timeRow}>
        <Text style={[styles.timeText, { color: appearance.text, fontFamily: appearance.font }]}>{formatClock(elapsedSeconds)}</Text>
        <Text style={[styles.timeText, { color: appearance.text, fontFamily: appearance.font }]}>-{formatClock(remaining)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrubberWrap: {
    paddingHorizontal: 30,
    paddingTop: 20,
  },
  scrubHitArea: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 12,
    marginVertical: -12,
    paddingHorizontal: HIT_INSET,
    marginHorizontal: -HIT_INSET,
  },
  scrubTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: BO.surfaceSunk,
    position: 'relative',
  },
  scrubFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: BO.primary,
    borderRadius: 3,
  },
  scrubThumb: {
    position: 'absolute',
    top: 2.5 - SCRUB_THUMB_SIZE / 2,
    width: SCRUB_THUMB_SIZE,
    height: SCRUB_THUMB_SIZE,
    marginLeft: -SCRUB_THUMB_SIZE / 2,
    borderRadius: SCRUB_THUMB_SIZE / 2,
    backgroundColor: '#fff',
    borderWidth: 3,
    borderColor: BO.primary,
    shadowColor: '#291f19',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 3,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  timeText: {
    fontFamily: BO.sans,
    fontSize: 11.5,
    fontWeight: '500',
    color: BO.textTer,
    fontVariant: ['tabular-nums'],
  },
});
