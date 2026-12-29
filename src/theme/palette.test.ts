// Every color is set in meditation.config.js, so a fork can pick text that does not read. This
// holds the text colors to WCAG AA (4.5:1, for body text) on every background they sit on.
import config from '../../meditation.config';
import { contrastRatio } from './contrast';

const AA_TEXT = 4.5;

type ColorName = keyof typeof config.colors;

const TEXT: ColorName[] = ['text', 'textSec', 'textTer'];
const BACKGROUNDS: ColorName[] = ['bg', 'bgWarm', 'surface'];

/** The screens draw white icons and labels on primary fills (PrimaryButton, Chip, badges). */
const INK_ON_PRIMARY = '#ffffff';

describe('meditation.config.js palette', () => {
  it.each(TEXT.flatMap((text) => BACKGROUNDS.map((bg) => [text, bg] as const)))(
    '%s on %s reads at AA',
    (text, bg) => {
      expect(contrastRatio(config.colors[text], config.colors[bg])).toBeGreaterThanOrEqual(AA_TEXT);
    },
  );

  it('white ink on primary reads at AA', () => {
    expect(contrastRatio(INK_ON_PRIMARY, config.colors.primary)).toBeGreaterThanOrEqual(AA_TEXT);
  });
});
