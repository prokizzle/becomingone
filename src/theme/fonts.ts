// The app's font files. Metro needs static require() paths, so the files have fixed names:
// replace the files in assets/fonts/ to change fonts. The family names come from
// meditation.config.js.

import config from '../../meditation.config';

const { serif, serifItalic, sans } = config.fonts;

export const FONT_ASSETS = {
  [serif.family]: require('../../assets/fonts/Serif-Regular.ttf'),
  [serifItalic.family]: require('../../assets/fonts/Serif-Italic.ttf'),
  [sans.faces['400'].family]: require('../../assets/fonts/Sans-Regular.otf'),
  [sans.faces['500'].family]: require('../../assets/fonts/Sans-Medium.otf'),
  [sans.faces['600'].family]: require('../../assets/fonts/Sans-SemiBold.otf'),
  [sans.faces['700'].family]: require('../../assets/fonts/Sans-Bold.otf'),
} as const;
