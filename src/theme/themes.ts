// Theme keys from the catalog, mapped to covers, labels and Library filters through
// `config.themes`. Pure module, no React imports, importable from tests.

import config from '../../meditation.config';
import type { ThemeDef } from '../config/types';

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

const THEME_BY_NAME: ReadonlyMap<string, ThemeDef> = new Map(
  config.themes.flatMap((theme) =>
    [theme.key, ...(theme.aliases ?? [])].map((name) => [normalize(name), theme] as const),
  ),
);

function findTheme(theme: string | null | undefined): ThemeDef | undefined {
  return theme ? THEME_BY_NAME.get(normalize(theme)) : undefined;
}

function knownCover(cover: string | undefined): string | undefined {
  return cover !== undefined && cover in config.covers ? cover : undefined;
}

/**
 * The cover key for a catalog theme. `seed` is a second key tried when `theme` is missing or
 * unknown (the Course screen passes the course id). Anything unknown gives `config.defaultCover`,
 * so a screen always has a cover to paint.
 */
export function coverKeyForTheme(theme: string | null | undefined, seed?: string): string {
  return (
    knownCover(findTheme(theme)?.cover) ?? knownCover(findTheme(seed)?.cover) ?? config.defaultCover
  );
}

/** The display label for a catalog theme; an unknown theme shows as it came, with spaces for - and _. */
export function themeLabelFor(theme: string): string {
  return findTheme(theme)?.label ?? theme.replaceAll(/[-_]/g, ' ');
}

/** The Library filter chips: All, then one per configured theme. */
export const THEME_FILTERS: readonly string[] = ['All', ...config.themes.map((t) => t.label)];
