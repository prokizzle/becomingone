// Design tokens, built from meditation.config.js. `BO` keeps its name so the screens that
// import it need no change; edit colors and font families in meditation.config.js.

import config from '../../meditation.config';

export const BO = {
  ...config.colors,
  // fonts (registered by src/theme/fonts.ts under these family names)
  serif: config.fonts.serif.family,
  serifItalic: config.fonts.serifItalic.family,
  sans: config.fonts.sans.faces['400'].family,
} as const;

// Painterly cover gradient palettes, three-stop radial, keyed by cover name.
export const COVER_PALETTES = config.covers;

/** A key of `COVER_PALETTES`. Unknown keys render the default cover. */
export type CoverKind = string;

const HEX = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/;

/** `#rrggbb` plus an alpha as an `rgba()` string, so tints follow the configured palette. */
export function withAlpha(hex: string, alpha: number): string {
  const match = HEX.exec(hex);
  if (!match) throw new Error(`withAlpha expects a #rrggbb hex color, got ${hex}`);
  const [r, g, b] = match.slice(1).map((pair) => Number.parseInt(pair, 16));
  return `rgba(${r},${g},${b},${alpha})`;
}
