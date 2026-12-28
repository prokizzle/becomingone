import config from '../../meditation.config';
import { coverKeyForTheme, THEME_FILTERS, themeLabelFor } from './themes';

describe('coverKeyForTheme', () => {
  it('an unknown theme falls back to the default cover', () => {
    expect(coverKeyForTheme('no-such-theme')).toBe(config.defaultCover);
    expect(coverKeyForTheme(undefined)).toBe(config.defaultCover);
    expect(coverKeyForTheme(null)).toBe(config.defaultCover);
    expect(coverKeyForTheme('')).toBe(config.defaultCover);
  });

  it('every configured theme maps to a defined cover', () => {
    for (const theme of config.themes) {
      const key = coverKeyForTheme(theme.key);
      expect(key).toBe(theme.cover);
      expect(config.covers[key]).toBeDefined();
    }
  });

  it('matches a theme by alias and ignores case', () => {
    const theme = config.themes[0];
    expect(coverKeyForTheme(theme.key.toUpperCase())).toBe(theme.cover);
    for (const alias of theme.aliases ?? []) {
      expect(coverKeyForTheme(alias)).toBe(theme.cover);
    }
  });

  it('uses the second key when the first is unknown', () => {
    const theme = config.themes[1];
    expect(coverKeyForTheme('no-such-theme', theme.key)).toBe(theme.cover);
    expect(coverKeyForTheme(undefined, theme.key)).toBe(theme.cover);
    expect(coverKeyForTheme('no-such-theme', 'also-unknown')).toBe(config.defaultCover);
  });
});

describe('themeLabelFor', () => {
  it('names a configured theme by its label', () => {
    for (const theme of config.themes) {
      expect(themeLabelFor(theme.key)).toBe(theme.label);
    }
  });

  it('shows an unknown theme as it came', () => {
    expect(themeLabelFor('evening walk')).toBe('evening walk');
  });

  it('spells out an unknown slug with spaces', () => {
    expect(themeLabelFor('evening-walk_slow')).toBe('evening walk slow');
  });
});

describe('THEME_FILTERS', () => {
  it('THEME_FILTERS starts with All', () => {
    expect(THEME_FILTERS[0]).toBe('All');
  });

  it('lists every configured theme label once, after All', () => {
    expect(THEME_FILTERS.slice(1)).toEqual(config.themes.map((t) => t.label));
  });
});

describe('the default config', () => {
  it('has a default cover that exists', () => {
    expect(config.covers[config.defaultCover]).toBeDefined();
  });

  it('every cover has three hex stops', () => {
    for (const stops of Object.values(config.covers)) {
      expect(stops).toHaveLength(3);
      for (const stop of stops) expect(stop).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('ships the focus, sleep, breath and body themes', () => {
    expect(config.themes.map((t) => t.key)).toEqual(['focus', 'sleep', 'breath', 'body']);
  });
});
