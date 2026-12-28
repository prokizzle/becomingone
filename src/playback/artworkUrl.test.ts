import { isArtworkUrl, resolveArtworkUrl, sessionArtworkUrl } from './artworkUrl';

describe('isArtworkUrl', () => {
  it('accepts https and file URLs, the two the native engines load', () => {
    expect(isArtworkUrl('https://cdn.example.com/cover.jpg?token=abc')).toBe(true);
    expect(isArtworkUrl('file:///var/mobile/cover.png')).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isArtworkUrl(undefined)).toBe(false);
    expect(isArtworkUrl('')).toBe(false);
    // The plain-http case is the input under test.
    expect(isArtworkUrl('http://cdn.example.com/cover.jpg')).toBe(false);
    expect(isArtworkUrl('storage://bucket/covers/a.jpg')).toBe(false);
    expect(isArtworkUrl('covers/a.jpg')).toBe(false);
  });
});

describe('resolveArtworkUrl', () => {
  it('has no artwork when the session has no cover', () => {
    expect(resolveArtworkUrl(undefined)).toBeUndefined();
  });

  it('passes an https or file URL through', () => {
    expect(resolveArtworkUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(resolveArtworkUrl('file:///covers/a.jpg')).toBe('file:///covers/a.jpg');
  });

  it('drops anything the engines cannot load', () => {
    // The plain-http case is the input under test.
    expect(resolveArtworkUrl('http://insecure.example.com/a.jpg')).toBeUndefined();
    expect(resolveArtworkUrl('covers/a.jpg')).toBeUndefined();
  });
});

describe('sessionArtworkUrl', () => {
  it("uses the lesson's own cover when the app has no cover lookup", async () => {
    await expect(sessionArtworkUrl({ lessonId: 'm1', ownAsset: 'https://cdn.example.com/own.jpg' })).resolves.toBe(
      'https://cdn.example.com/own.jpg',
    );
  });

  it("uses the app's cover lookup (a session cover wins over the lesson's own)", async () => {
    const findCover = jest.fn(async () => 'https://cdn.example.com/session.jpg');
    await expect(
      sessionArtworkUrl({ lessonId: 'm1', ownAsset: 'https://cdn.example.com/own.jpg', findCover }),
    ).resolves.toBe('https://cdn.example.com/session.jpg');
    expect(findCover).toHaveBeenCalledWith('m1', 'https://cdn.example.com/own.jpg');
  });

  it("falls back to the lesson's own cover when the lookup fails", async () => {
    const findCover = jest.fn(async () => {
      throw new Error('offline');
    });
    await expect(
      sessionArtworkUrl({ lessonId: 'm1', ownAsset: 'https://cdn.example.com/own.jpg', findCover }),
    ).resolves.toBe('https://cdn.example.com/own.jpg');
  });

  it('gives up after the timeout so a slow cover never holds back playback', async () => {
    jest.useFakeTimers();
    try {
      const pending = sessionArtworkUrl({
        lessonId: 'm1',
        findCover: () => new Promise<string | undefined>(() => undefined),
        timeoutMs: 1000,
      });
      jest.advanceTimersByTime(1000);
      await expect(pending).resolves.toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });
});
