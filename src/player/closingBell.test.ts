import { CLOSING_BELL_MS } from '@prokizzle/meditation-catalog';
import { createFindBell } from './closingBell';
import type { ClosingBellSettings } from './playerSettings';

const ON: ClosingBellSettings = { enabled: true, defaultOn: true, durationMs: CLOSING_BELL_MS };
const BELL_URI = 'file:///bundle/bell.mp3';

function build(settings: ClosingBellSettings, stored: boolean | Error = true, uri: string | null = BELL_URI) {
  const preference = {
    load: jest.fn(async () => {
      if (stored instanceof Error) throw stored;
      return stored;
    }),
  };
  const localUri = jest.fn(async () => uri);
  const find = createFindBell({ settings, listenerId: 'device', preference, localUri });
  return { find, preference, localUri };
}

describe('createFindBell', () => {
  it('rings the bundled bell, at the configured length, while the switch is on', async () => {
    const { find, preference } = build(ON);
    await expect(find?.()).resolves.toEqual({ url: BELL_URI, durationMs: CLOSING_BELL_MS });
    expect(preference.load).toHaveBeenCalledWith('device');
  });

  it('rings no bell, and loads no sound, once the listener switches it off', async () => {
    const { find, localUri } = build(ON, false);
    await expect(find?.()).resolves.toBeNull();
    expect(localUri).not.toHaveBeenCalled();
  });

  it('an unreadable switch falls back to the config’s default', async () => {
    await expect(build(ON, new Error('disk')).find?.()).resolves.toEqual({ url: BELL_URI, durationMs: CLOSING_BELL_MS });
    await expect(build({ ...ON, defaultOn: false }, new Error('disk')).find?.()).resolves.toBeNull();
  });

  it('a bell sound that will not load gives no bell', async () => {
    await expect(build(ON, true, null).find?.()).resolves.toBeNull();
  });

  it('a config with the bell disabled offers no bell at all', () => {
    expect(build({ ...ON, enabled: false }).find).toBeUndefined();
  });
});
