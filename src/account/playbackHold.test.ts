import {
  isSessionCompletionSuspended,
  runSessionCompletion,
  signOutHoldingPlayback,
  type PlaybackHold,
} from './playbackHold';

function playback(playing: boolean): PlaybackHold & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    isPlaying: () => playing,
    pause: jest.fn(() => {
      calls.push('pause');
    }),
    resume: jest.fn(async () => {
      calls.push(`resume:${isSessionCompletionSuspended() ? 'suspended' : 'live'}`);
    }),
    stop: jest.fn(async () => {
      calls.push(`stop:${isSessionCompletionSuspended() ? 'suspended' : 'live'}`);
    }),
    clear: jest.fn(() => {
      calls.push('clear');
    }),
  };
}

describe('signOutHoldingPlayback (BOI-33)', () => {
  it('pauses and suspends completion for the whole auth change, then ends the old session', async () => {
    const p = playback(true);
    const result = await signOutHoldingPlayback(async () => {
      p.calls.push(`signOut:${isSessionCompletionSuspended() ? 'suspended' : 'live'}`);
      return 'anonymous' as const;
    }, p);
    expect(result).toBe('anonymous');
    expect(p.calls).toEqual(['pause', 'signOut:suspended', 'stop:suspended', 'clear']);
    expect(isSessionCompletionSuspended()).toBe(false);
  });

  it('restores playback and completion when the sign-out fails', async () => {
    const p = playback(true);
    const failure = new Error('offline');
    await expect(
      signOutHoldingPlayback(async () => {
        throw failure;
      }, p),
    ).rejects.toBe(failure);
    expect(p.calls).toEqual(['pause', 'resume:live']);
    expect(p.stop).not.toHaveBeenCalled();
    expect(isSessionCompletionSuspended()).toBe(false);
  });

  it('leaves idle playback alone, and does not start it on failure', async () => {
    const p = playback(false);
    await expect(
      signOutHoldingPlayback(async () => {
        throw new Error('offline');
      }, p),
    ).rejects.toThrow('offline');
    expect(p.pause).not.toHaveBeenCalled();
    expect(p.resume).not.toHaveBeenCalled();
    await signOutHoldingPlayback(async () => 'signed-out' as const, p);
    expect(p.calls).toEqual(['stop:suspended', 'clear']);
  });

  it('keeps completion suspended until every overlapping hold has ended', async () => {
    let finishFirst: () => void = () => undefined;
    const first = signOutHoldingPlayback(
      () => new Promise<'anonymous'>((resolve) => (finishFirst = () => resolve('anonymous'))),
      playback(false),
    );
    await signOutHoldingPlayback(async () => 'anonymous' as const, playback(false));
    expect(isSessionCompletionSuspended()).toBe(true);
    finishFirst();
    await first;
    expect(isSessionCompletionSuspended()).toBe(false);
  });

  it('runs a completion straight away when no account change is under way', () => {
    const complete = jest.fn();
    runSessionCompletion(complete);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('replays the latest finish held during a failed sign-out instead of resuming the ended lesson', async () => {
    const p = playback(true);
    const stale = jest.fn();
    const complete = jest.fn(() => {
      p.calls.push(`complete:${isSessionCompletionSuspended() ? 'suspended' : 'live'}`);
    });
    await expect(
      signOutHoldingPlayback(async () => {
        runSessionCompletion(stale);
        runSessionCompletion(complete);
        throw new Error('offline');
      }, p),
    ).rejects.toThrow('offline');
    expect(stale).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalledTimes(1);
    expect(p.calls).toEqual(['pause', 'complete:live']);
    expect(p.resume).not.toHaveBeenCalled();
  });

  it('drops a finish held during a sign-out that succeeds: it belongs to the account that left', async () => {
    const complete = jest.fn();
    await signOutHoldingPlayback(async () => {
      runSessionCompletion(complete);
      return 'anonymous' as const;
    }, playback(true));
    expect(complete).not.toHaveBeenCalled();
    // Nothing left over for a later failed hold to replay.
    await expect(
      signOutHoldingPlayback(async () => {
        throw new Error('offline');
      }, playback(false)),
    ).rejects.toThrow('offline');
    expect(complete).not.toHaveBeenCalled();
  });

  it('holds a finish until the last overlapping hold ends', async () => {
    let failFirst: () => void = () => undefined;
    const complete = jest.fn();
    const first = signOutHoldingPlayback(
      () => new Promise<'anonymous'>((_resolve, reject) => (failFirst = () => reject(new Error('offline')))),
      playback(false),
    );
    const second = signOutHoldingPlayback(async () => {
      runSessionCompletion(complete);
      throw new Error('offline');
    }, playback(false));
    await expect(second).rejects.toThrow('offline');
    expect(complete).not.toHaveBeenCalled();
    failFirst();
    await expect(first).rejects.toThrow('offline');
    expect(complete).toHaveBeenCalledTimes(1);
  });
});
