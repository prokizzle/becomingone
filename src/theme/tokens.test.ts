import config from '../../meditation.config';
import { BO, COVER_PALETTES, withAlpha } from './tokens';

describe('BO design tokens', () => {
  it('takes every palette color from meditation.config.js', () => {
    for (const [key, value] of Object.entries(config.colors)) {
      expect(BO[key as keyof typeof config.colors]).toBe(value);
    }
  });

  it('takes the font families from meditation.config.js', () => {
    expect(BO.serif).toBe(config.fonts.serif.family);
    expect(BO.serifItalic).toBe(config.fonts.serifItalic.family);
    expect(BO.sans).toBe(config.fonts.sans.faces['400'].family);
  });

  it('has tab bar background as rgba string', () => {
    expect(BO.tabBarBg).toContain('rgba');
  });

  it('all palette values are valid hex colors', () => {
    const hexColor = /^#[0-9a-fA-F]{6}$/;
    const paletteKeys = [
      'primary', 'primaryLight', 'primaryDark',
      'bg', 'bgWarm', 'surface', 'surfaceSunk',
      'line', 'lineSoft',
      'text', 'textSec', 'textTer',
      'success', 'warning', 'error', 'locked', 'scrim',
    ] as const;
    for (const key of paletteKeys) {
      expect(BO[key]).toMatch(hexColor);
    }
  });
});

describe('COVER_PALETTES', () => {
  it('is the cover map from meditation.config.js', () => {
    expect(COVER_PALETTES).toBe(config.covers);
  });

  it('no palette has duplicate adjacent stops', () => {
    for (const palette of Object.values(COVER_PALETTES)) {
      expect(palette[0]).not.toBe(palette[1]);
      expect(palette[1]).not.toBe(palette[2]);
    }
  });
});

describe('withAlpha', () => {
  it('turns a hex color into rgba', () => {
    expect(withAlpha('#a07259', 0.1)).toBe('rgba(160,114,89,0.1)');
  });

  it('accepts uppercase hex', () => {
    expect(withAlpha('#FFFFFF', 1)).toBe('rgba(255,255,255,1)');
  });

  it('rejects a color that is not six-digit hex', () => {
    expect(() => withAlpha('red', 0.5)).toThrow(/hex/);
  });
});
