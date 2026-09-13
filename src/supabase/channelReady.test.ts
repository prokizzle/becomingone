import { subscribeAndWait, type SubscribableChannel } from './channelReady';

type StatusCallback = (status: string, err?: Error) => void;

function fakeChannel(): { channel: SubscribableChannel; emit: StatusCallback; subscribeCalls: number } {
  let cb: StatusCallback | undefined;
  const state = { subscribeCalls: 0 };
  const channel: SubscribableChannel = {
    subscribe(callback) {
      state.subscribeCalls += 1;
      cb = callback;
      return channel;
    },
  };
  return {
    channel,
    emit: (status, err) => cb?.(status, err),
    get subscribeCalls() { return state.subscribeCalls; },
  };
}

describe('subscribeAndWait', () => {
  it('does not resolve until the channel reports SUBSCRIBED', async () => {
    const f = fakeChannel();
    let settled = false;
    const p = subscribeAndWait(f.channel).then(() => { settled = true; });
    await Promise.resolve();
    expect(f.subscribeCalls).toBe(1);
    expect(settled).toBe(false);

    f.emit('SUBSCRIBED');
    await p;
    expect(settled).toBe(true);
  });

  it.each(['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'])('rejects on %s', async (status) => {
    const f = fakeChannel();
    const p = subscribeAndWait(f.channel);
    f.emit(status);
    await expect(p).rejects.toThrow(status);
  });

  it('rejects with the error the channel supplies', async () => {
    const f = fakeChannel();
    const p = subscribeAndWait(f.channel);
    f.emit('CHANNEL_ERROR', new Error('join refused'));
    await expect(p).rejects.toThrow('join refused');
  });

  it('keeps waiting through statuses that are neither success nor failure', async () => {
    const f = fakeChannel();
    let settled = false;
    const p = subscribeAndWait(f.channel).then(() => { settled = true; });
    f.emit('JOINING');
    await Promise.resolve();
    expect(settled).toBe(false);
    f.emit('SUBSCRIBED');
    await p;
    expect(settled).toBe(true);
  });

  it('ignores statuses after it has settled', async () => {
    const f = fakeChannel();
    const p = subscribeAndWait(f.channel);
    f.emit('SUBSCRIBED');
    f.emit('CLOSED');
    await expect(p).resolves.toBeUndefined();
  });
});
