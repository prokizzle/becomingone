import config from '../../meditation.config';
import type { CoverKind } from '../theme/tokens';

export { THEME_FILTERS } from '../theme/themes';

/** A Library chip label: 'All' or a configured theme label. */
export type ThemeFilter = string;

export function matchesThemeFilter(kind: CoverKind, filter: ThemeFilter): boolean {
  if (filter === 'All') return true;
  const theme = config.themes.find((t) => t.label === filter);
  return theme !== undefined && theme.cover === kind;
}
