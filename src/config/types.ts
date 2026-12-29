// The shape of meditation.config.js (checked through its JSDoc @type). Pure types: no React Native imports, so both the Expo
// config loader (app.config.ts, in Node) and Metro (the app) can read the config.

/** One content theme: catalog meditations carry `key` (or an alias) in their `theme` field. */
export type ThemeDef = {
  key: string;
  /** Shown on the Library filter chips and the player. */
  label: string;
  /** A key of `covers`. */
  cover: string;
  /** Other spellings the catalog may use for this theme. Matched without regard to case. */
  aliases?: readonly string[];
};

export type FontFace = { family: string };

export type MeditationConfig = {
  app: {
    name: string;
    slug: string;
    scheme: string;
    version: string;
    userInterfaceStyle?: 'light' | 'dark' | 'automatic';
  };
  ids: { ios: string; android: string; appleTeamId?: string };
  eas?: { projectId?: string; owner?: string };
  /** Prefix for every key the app writes to AsyncStorage. */
  storageNamespace: string;
  colors: {
    primary: string;
    primaryLight: string;
    primaryDark: string;
    bg: string;
    bgWarm: string;
    surface: string;
    surfaceSunk: string;
    tabBarBg: string;
    line: string;
    lineSoft: string;
    text: string;
    textSec: string;
    textTer: string;
    success: string;
    warning: string;
    error: string;
    locked: string;
    /** Dark tint laid over covers behind text. */
    scrim: string;
  };
  /**
   * Family names the app registers for the fixed font files in assets/fonts/
   * (Serif-Regular, Serif-Italic, Sans-Regular, Sans-Medium, Sans-SemiBold, Sans-Bold).
   */
  fonts: {
    serif: FontFace;
    serifItalic: FontFace;
    sans: { faces: Record<'400' | '500' | '600' | '700', FontFace> };
  };
  /** Three-stop radial gradients, keyed by cover name. */
  covers: Readonly<Record<string, readonly [string, string, string]>>;
  /** The cover used when a theme or cover key is unknown. Must be a key of `covers`. */
  defaultCover: string;
  themes: readonly ThemeDef[];
  icons: {
    /** 1024x1024 PNG, no transparency. */
    app: string;
    android: { foreground: string; monochrome?: string; background?: string; backgroundColor?: string };
  };
  splash: { image: string; backgroundColor?: string; resizeMode?: 'contain' | 'cover' };
  catalog: {
    /** The catalog.json URL, or null to use only the sample catalog bundled with the app. */
    url: string | null;
    name: string;
    /** 'standard' pads short chunk-built sessions to the kit's minimum; 'none' plays them as built. */
    floor: 'standard' | 'none';
  };
  library: {
    /** When true, a course lesson unlocks after the one before it is played. */
    sequentialCourses: boolean;
  };
  health: { shareUsage: string; updateUsage: string };
  player?: {
    defaultAmbientPath?: string;
    defaultAmbientLabel?: string;
    /**
     * The standard session lengths, in whole minutes from 1 to 180, ascending. Before a meditation
     * starts its page offers the recording's own length and each of these that is longer. Leave it
     * out or empty to offer no lengths: every session plays as recorded.
     */
    sessionMinutes?: readonly number[];
    /** The bell a session ends with (assets/sounds/bell.mp3). Leave it out for the defaults below. */
    closingBell?: {
      /** False rings no bell and hides its Settings switch. Default true. */
      enabled?: boolean;
      /** Whether the bell rings before the listener chooses in Settings. Default true. */
      defaultOn?: boolean;
      /** The bell file's length in milliseconds. Default 8000, the room the kit keeps for it. */
      durationMs?: number;
    };
  };
};
