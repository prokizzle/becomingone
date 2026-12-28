/** The two URL kinds both native engines download for lock-screen artwork. */
export function isArtworkUrl(value: string | undefined): value is string {
  return !!value && (value.startsWith('https://') || value.startsWith('file://'));
}

/**
 * The session cover as a URL the native engine can load. The catalog reader hands out absolute
 * URLs, so an https or file URL passes through; anything else gives no artwork, and the engine
 * shows the app icon: a missing cover never blocks playback.
 */
export function resolveArtworkUrl(asset: string | undefined): string | undefined {
  return isArtworkUrl(asset) ? asset : undefined;
}

/** How long a session waits for its cover before it plays with the app icon instead. */
export const ARTWORK_TIMEOUT_MS = 3000;

/**
 * The lock-screen artwork for a session. `findCover` is the app's cover lookup (a session's cover
 * can win over the lesson's own); without one, or when it fails, the lesson's own
 * cover is used. Settles within `timeoutMs` with no artwork rather than delaying playback.
 */
export function sessionArtworkUrl(args: {
  lessonId: string;
  ownAsset?: string;
  findCover?: (lessonId: string, ownAsset: string | undefined) => Promise<string | undefined>;
  timeoutMs?: number;
}): Promise<string | undefined> {
  const { lessonId, ownAsset, findCover, timeoutMs = ARTWORK_TIMEOUT_MS } = args;
  const resolve = async (): Promise<string | undefined> => {
    const asset = findCover ? await findCover(lessonId, ownAsset).catch(() => ownAsset) : ownAsset;
    return resolveArtworkUrl(asset);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((done) => {
    timer = setTimeout(() => done(undefined), timeoutMs);
  });
  return Promise.race([resolve(), timeout]).finally(() => clearTimeout(timer));
}
