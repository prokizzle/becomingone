import { composite, contrastRatio, relativeLuminance } from './contrast';

describe('relativeLuminance', () => {
  it('is 0 for black and 1 for white', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 10);
  });

  it('weights green most and blue least, as WCAG does', () => {
    expect(relativeLuminance('#00ff00')).toBeCloseTo(0.7152, 4);
    expect(relativeLuminance('#ff0000')).toBeCloseTo(0.2126, 4);
    expect(relativeLuminance('#0000ff')).toBeCloseTo(0.0722, 4);
  });

  it('reads upper-case hex', () => {
    expect(relativeLuminance('#4F6D8A')).toBe(relativeLuminance('#4f6d8a'));
  });

  it('rejects anything but six-digit hex', () => {
    expect(() => relativeLuminance('#fff')).toThrow('#rrggbb');
    expect(() => relativeLuminance('rgba(0,0,0,0.5)')).toThrow('#rrggbb');
  });
});

describe('contrastRatio', () => {
  it('measures the ends of the WCAG scale', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#4f6d8a', '#4f6d8a')).toBe(1);
  });

  it('matches a known figure', () => {
    // #767676 on white is the classic lightest grey that passes AA.
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#1c2630', '#e6ebf0')).toBe(contrastRatio('#e6ebf0', '#1c2630'));
  });
});

describe('composite', () => {
  it('lays a color over its host at the given alpha', () => {
    expect(composite('#000000', 0x80 / 255, '#ffffff')).toBe('#7f7f7f');
    expect(composite('#4f6d8a', 0, '#e6ebf0')).toBe('#e6ebf0');
    expect(composite('#4f6d8a', 1, '#e6ebf0')).toBe('#4f6d8a');
  });

  it('rejects an alpha outside 0..1', () => {
    expect(() => composite('#000000', 1.5, '#ffffff')).toThrow('alpha');
    expect(() => composite('#000000', -0.1, '#ffffff')).toThrow('alpha');
    expect(() => composite('#000000', Number.NaN, '#ffffff')).toThrow('alpha');
  });
});
