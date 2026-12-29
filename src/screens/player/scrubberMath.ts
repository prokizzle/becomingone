import { clampProgress, formatClock } from '@prokizzle/meditation-playback';

/** Horizontal travel (pt) past which a drag that started on the scrubber becomes a scrub. */
export const SCRUB_LOCK_SLOP = 4;
/** Travel (pt) within which an unlocked release still counts as a tap-to-seek. */
export const SCRUB_TAP_SLOP = 10;

/** The track's width inside a hit area that overhangs it by `inset` on each side. */
export function scrubTrackWidth(hitWidth: number, inset: number): number {
  return Math.max(0, hitWidth - 2 * inset);
}

/**
 * Where a scrub starts, as a fraction of the track. `x` is relative to the hit area, which
 * overhangs the track by `inset` on each side so the thumb's overhang at either end can be
 * grabbed. The Scrubber makes the track's children ignore touches so the thumb never becomes the
 * target (a thumb-relative x is what made a grab jump playback to near 0:00).
 */
export function scrubStartFraction(x: number, trackWidth: number, inset = 0): number | null {
  if (trackWidth <= 0) return null;
  return clampProgress((x - inset) / trackWidth);
}

/** The fraction under the finger after it moved `dx` from where it grabbed. */
export function scrubFraction(startFraction: number, dx: number, trackWidth: number): number | null {
  if (trackWidth <= 0) return null;
  return clampProgress((startFraction * trackWidth + dx) / trackWidth);
}

/**
 * Whether a drag is a scrub. It locks once horizontal travel passes the slop and outweighs the
 * vertical; until then the gesture may still be a page scroll, which the scrubber gives up.
 */
export function isHorizontalScrub(locked: boolean, dx: number, dy: number): boolean {
  if (locked) return true;
  return Math.abs(dx) > SCRUB_LOCK_SLOP && Math.abs(dx) > Math.abs(dy);
}

/**
 * What a gesture's end does: a locked scrub seeks to the finger (on release, and when the system
 * cancels it); an unlocked release that barely moved is a tap, seeking to where it touched; anything
 * else (a vertical drag, a cancel before the lock) is dropped without a seek.
 */
export function scrubEndAction(args: {
  locked: boolean;
  dx: number;
  dy: number;
  cause: 'release' | 'terminate';
}): 'seek-drag' | 'seek-start' | 'drop' {
  if (args.locked) return 'seek-drag';
  if (args.cause === 'terminate') return 'drop';
  return Math.abs(args.dx) <= SCRUB_TAP_SLOP && Math.abs(args.dy) <= SCRUB_TAP_SLOP ? 'seek-start' : 'drop';
}

/** The fraction a gesture's end seeks to, or null when it seeks nowhere. */
export function scrubEndTarget(
  action: ReturnType<typeof scrubEndAction>,
  positions: { drag: number | null; start: number | null },
): number | null {
  if (action === 'seek-drag') return positions.drag;
  if (action === 'seek-start') return positions.start;
  return null;
}

/** What VoiceOver and TalkBack read for the scrubber: "1:35 of 10:00". */
export function scrubberAccessibilityText(elapsedSeconds: number, totalSeconds: number): string {
  return `${formatClock(elapsedSeconds)} of ${formatClock(totalSeconds)}`;
}
