import {
  SCRUB_LOCK_SLOP,
  SCRUB_TAP_SLOP,
  isHorizontalScrub,
  scrubberAccessibilityText,
  scrubEndAction,
  scrubEndTarget,
  scrubFraction,
  scrubStartFraction,
  scrubTrackWidth,
} from './scrubberMath';

describe('scrubber math', () => {
  it('grabs at the touch point on the track, not on the thumb', () => {
    // The track is the touch target (its children take no touches), so x is track-relative.
    expect(scrubStartFraction(75, 300)).toBe(0.25);
    expect(scrubStartFraction(147, 300)).toBeCloseTo(0.49);
  });

  it('follows the finger from where it grabbed', () => {
    expect(scrubFraction(0.49, 78, 300)).toBeCloseTo(0.75);
    expect(scrubFraction(0.25, -30, 300)).toBeCloseTo(0.15);
  });

  it('clamps to the track ends', () => {
    expect(scrubFraction(0.9, 300, 300)).toBe(1);
    expect(scrubFraction(0.1, -300, 300)).toBe(0);
    expect(scrubStartFraction(-4, 300)).toBe(0);
  });

  it('has no position before the track is laid out', () => {
    expect(scrubStartFraction(10, 0)).toBeNull();
    expect(scrubFraction(0.5, 10, 0)).toBeNull();
  });

  it('reads the position as elapsed of total', () => {
    expect(scrubberAccessibilityText(95, 600)).toBe('1:35 of 10:00');
    expect(scrubberAccessibilityText(0, 0)).toBe('0:00 of 0:00');
  });

  it('reads x from a hit area that overhangs the track by an inset on each side', () => {
    // The hit area reaches half a thumb past either end, so the thumb's overhang can be grabbed.
    expect(scrubTrackWidth(315, 7.5)).toBe(300);
    expect(scrubStartFraction(82.5, 300, 7.5)).toBe(0.25);
    expect(scrubStartFraction(2, 300, 7.5)).toBe(0);
    expect(scrubStartFraction(313, 300, 7.5)).toBe(1);
    expect(scrubTrackWidth(10, 7.5)).toBe(0);
  });

  describe('which way the finger is going', () => {
    it('locks onto a scrub once horizontal movement passes the slop and dominates', () => {
      expect(isHorizontalScrub(false, SCRUB_LOCK_SLOP + 1, 0)).toBe(true);
      expect(isHorizontalScrub(false, -(SCRUB_LOCK_SLOP + 1), 2)).toBe(true);
    });

    it('does not lock on a jitter or a mostly vertical move (a page scroll)', () => {
      expect(isHorizontalScrub(false, SCRUB_LOCK_SLOP, 0)).toBe(false);
      expect(isHorizontalScrub(false, 12, 30)).toBe(false);
    });

    it('stays locked once locked, whatever the finger does next', () => {
      expect(isHorizontalScrub(true, 0, 80)).toBe(true);
    });
  });

  describe('how a gesture ends', () => {
    it('a locked scrub seeks to the finger on release, and on a system cancel', () => {
      expect(scrubEndAction({ locked: true, dx: 40, dy: 3, cause: 'release' })).toBe('seek-drag');
      expect(scrubEndAction({ locked: true, dx: 40, dy: 3, cause: 'terminate' })).toBe('seek-drag');
    });

    it('a release that barely moved is a tap: seek to where it touched', () => {
      expect(scrubEndAction({ locked: false, dx: 2, dy: SCRUB_TAP_SLOP, cause: 'release' })).toBe('seek-start');
    });

    it('a vertical drag released on the track, or any unlocked cancel, never seeks', () => {
      expect(scrubEndAction({ locked: false, dx: 3, dy: 40, cause: 'release' })).toBe('drop');
      expect(scrubEndAction({ locked: false, dx: 1, dy: 1, cause: 'terminate' })).toBe('drop');
    });
  });

  it('seeks a locked scrub to the finger, a tap to its touch point, and a drop nowhere', () => {
    const positions = { drag: 0.7, start: 0.2 };
    expect(scrubEndTarget('seek-drag', positions)).toBe(0.7);
    expect(scrubEndTarget('seek-start', positions)).toBe(0.2);
    expect(scrubEndTarget('drop', positions)).toBeNull();
  });
});
