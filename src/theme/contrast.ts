// WCAG 2 contrast math for the palette in meditation.config.js. Colors are `#rrggbb`, the form
// the config uses for every solid color.

const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

type Rgb = [number, number, number];

function toRgb(hex: string): Rgb {
  const match = HEX.exec(hex);
  if (!match) throw new Error(`expected a #rrggbb color, got ${hex}`);
  return [match[1], match[2], match[3]].map((pair) => Number.parseInt(pair, 16)) as Rgb;
}

function toHex(rgb: readonly number[]): string {
  return `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/** WCAG relative luminance of a `#rrggbb` color: 0 for black, 1 for white. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two `#rrggbb` colors, from 1 to 21. Order does not matter. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * `color` laid over `host` at `alpha` (0 to 1), as the screen shows it: the solid color to measure
 * a translucent tint by.
 */
export function composite(color: string, alpha: number, host: string): string {
  if (!(alpha >= 0 && alpha <= 1)) throw new Error(`alpha must be between 0 and 1, got ${alpha}`);
  const top = toRgb(color);
  const under = toRgb(host);
  return toHex(top.map((v, i) => v * alpha + under[i] * (1 - alpha)));
}
