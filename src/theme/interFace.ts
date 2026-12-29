// Map a sans weight literal to the exact font face registered by src/theme/fonts.ts.
// Without this map, React Native ignores `fontWeight` for custom families.
import config from '../../meditation.config';

const { faces } = config.fonts.sans;

export const INTER_FACE: Record<'400' | '500' | '600' | '700', string> = {
  '400': faces['400'].family,
  '500': faces['500'].family,
  '600': faces['600'].family,
  '700': faces['700'].family,
};
