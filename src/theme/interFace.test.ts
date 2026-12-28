import config from '../../meditation.config';
import { INTER_FACE } from './interFace';

describe('INTER_FACE', () => {
  it('maps each sans weight to the face named in meditation.config.js', () => {
    for (const weight of ['400', '500', '600', '700'] as const) {
      expect(INTER_FACE[weight]).toBe(config.fonts.sans.faces[weight].family);
    }
  });

  it('has exactly 4 entries', () => {
    expect(Object.keys(INTER_FACE)).toHaveLength(4);
  });
});
