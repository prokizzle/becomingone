import config from '../../meditation.config';
import { matchesThemeFilter, THEME_FILTERS } from './libraryFilters';

describe('THEME_FILTERS', () => {
  it('has All plus one chip per configured theme', () => {
    expect(THEME_FILTERS).toHaveLength(config.themes.length + 1);
  });

  it('starts with All', () => {
    expect(THEME_FILTERS[0]).toBe('All');
  });
});

describe('matchesThemeFilter', () => {
  it('returns true for All filter regardless of cover', () => {
    expect(matchesThemeFilter(config.defaultCover, 'All')).toBe(true);
    expect(matchesThemeFilter('no-such-cover', 'All')).toBe(true);
  });

  it('matches each theme chip to its own cover only', () => {
    for (const theme of config.themes) {
      expect(matchesThemeFilter(theme.cover, theme.label)).toBe(true);
      for (const other of config.themes) {
        if (other.cover !== theme.cover) {
          expect(matchesThemeFilter(other.cover, theme.label)).toBe(false);
        }
      }
    }
  });

  it('matches nothing for a chip the config does not know', () => {
    expect(matchesThemeFilter(config.defaultCover, 'No Such Chip')).toBe(false);
  });
});
