import { CLOSING_BELL_MS } from '@prokizzle/meditation-catalog';
import { CLOSING_BELL_DEFAULT_ON } from '@prokizzle/meditation-playback';
import config from '../../meditation.config';
import { playerSettings, resolvePlayerSettings } from './playerSettings';

describe('resolvePlayerSettings', () => {
  it('rings the kit’s bell by default when the config says nothing', () => {
    expect(resolvePlayerSettings(undefined).closingBell).toEqual({
      enabled: true,
      defaultOn: CLOSING_BELL_DEFAULT_ON,
      durationMs: CLOSING_BELL_MS,
    });
    expect(resolvePlayerSettings({}).closingBell.enabled).toBe(true);
  });

  it('takes the config’s switch, default and length', () => {
    expect(resolvePlayerSettings({ closingBell: { enabled: false, defaultOn: false, durationMs: 6000 } }).closingBell).toEqual({
      enabled: false,
      defaultOn: false,
      durationMs: 6000,
    });
  });

  it('rejects a bell length that is not a positive number of milliseconds', () => {
    expect(() => resolvePlayerSettings({ closingBell: { durationMs: 0 } })).toThrow(/closingBell.durationMs/);
    expect(() => resolvePlayerSettings({ closingBell: { durationMs: Number.NaN } })).toThrow(/closingBell.durationMs/);
  });

  it('the template’s config turns the bell on, as the kit does by default', () => {
    expect(playerSettings.closingBell.enabled).toBe(true);
    expect(playerSettings.closingBell.defaultOn).toBe(CLOSING_BELL_DEFAULT_ON);
    expect(config.player?.closingBell?.defaultOn).toBe(CLOSING_BELL_DEFAULT_ON);
  });

  it('offers no session lengths when the config lists none', () => {
    expect(resolvePlayerSettings(undefined).sessionMinutes).toEqual([]);
    expect(resolvePlayerSettings({ sessionMinutes: [] }).sessionMinutes).toEqual([]);
  });

  it('takes the config’s standard lengths', () => {
    expect(resolvePlayerSettings({ sessionMinutes: [5, 10, 180] }).sessionMinutes).toEqual([5, 10, 180]);
  });

  it.each([
    [[0, 5]],
    [[5, 2.5]],
    [[10, 5]],
    [[5, 5]],
    [[200]],
  ])('rejects standard lengths %j that are not whole, ascending minutes from 1 to 180', (minutes) => {
    expect(() => resolvePlayerSettings({ sessionMinutes: minutes })).toThrow(/player.sessionMinutes/);
  });

  it('the template’s config offers ascending standard lengths', () => {
    expect(playerSettings.sessionMinutes.length).toBeGreaterThan(0);
  });
});
