import { createPlayerDock } from './dock';
import { PLAYER_BAR, PLAYER_FULL } from './viewNames';
import { TAB_BAR_HEIGHT } from '../navigation/tabBar';

function fakePlayer() {
  let settle: () => void = () => undefined;
  return {
    mount: jest.fn(
      () =>
        new Promise<void>((resolve) => {
          settle = resolve;
        }),
    ),
    dismiss: jest.fn(),
    settle: () => settle(),
  };
}

describe('player dock', () => {
  it('mounts the bar and full player once, sharing a mount in flight', async () => {
    const player = fakePlayer();
    const dock = createPlayerDock(player);
    const first = dock.mount();
    const second = dock.mount();
    player.settle();
    await Promise.all([first, second]);
    await dock.mount();
    expect(player.mount).toHaveBeenCalledTimes(1);
    expect(player.mount).toHaveBeenCalledWith({
      barComponent: PLAYER_BAR,
      playerComponent: PLAYER_FULL,
      bottomOffset: TAB_BAR_HEIGHT,
    });
  });

  it('mounts again after a dismiss', async () => {
    const player = fakePlayer();
    const dock = createPlayerDock(player);
    const first = dock.mount();
    player.settle();
    await first;
    dock.dismiss();
    expect(player.dismiss).toHaveBeenCalledTimes(1);
    const again = dock.mount();
    player.settle();
    await again;
    expect(player.mount).toHaveBeenCalledTimes(2);
  });

  it('a failed mount can be retried', async () => {
    const player = { mount: jest.fn().mockRejectedValueOnce(new Error('no root')).mockResolvedValue(undefined), dismiss: jest.fn() };
    const dock = createPlayerDock(player);
    await expect(dock.mount()).rejects.toThrow('no root');
    await dock.mount();
    expect(player.mount).toHaveBeenCalledTimes(2);
  });
});
