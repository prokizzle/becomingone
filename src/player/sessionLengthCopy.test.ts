import { sessionLengthOptions } from '@prokizzle/meditation-playback';
import { defaultLengthLabel, defaultLengthSpoken, SESSION_LENGTH_LABELS } from './sessionLengthCopy';

describe('session length copy', () => {
  it('names the recording’s own length first, then each longer standard length', () => {
    const options = sessionLengthOptions(12 + 20 / 60, [10, 15, 20], SESSION_LENGTH_LABELS);
    expect(options.map((o) => o.label)).toEqual(['12 min, as recorded', '15 min', '20 min']);
    expect(options.map((o) => o.accessibilityLabel)).toEqual(['As recorded, 12 minutes', '15 minutes', '20 minutes']);
  });

  it('says one minute, not one minutes', () => {
    expect(sessionLengthOptions(0.1, [], SESSION_LENGTH_LABELS)[0].accessibilityLabel).toBe('As recorded, 1 minute');
  });

  it('names the default length for Settings', () => {
    expect(defaultLengthLabel(null)).toBe('As recorded');
    expect(defaultLengthLabel(20)).toBe('20 min');
    expect(defaultLengthSpoken(null)).toBe('As recorded');
    expect(defaultLengthSpoken(20)).toBe('20 minutes');
  });
});
