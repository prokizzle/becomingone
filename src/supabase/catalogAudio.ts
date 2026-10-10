/**
 * Signed URLs for catalog audio in a private Storage bucket (SAT-126 PR 2).
 *
 * A catalog row names its audio as `storage://<bucket>/<object key>`. The bucket is private, and
 * Storage lets a reader sign an object only when a catalog row they can read names it, so a
 * listener reaches published audio and a listed reviewer drafts too.
 *
 * Both native players cache audio by the full URL, token included. A URL is therefore reused while
 * it has more than an hour left, so a session inside that window hits the cache instead of
 * downloading the audio again. iOS fetches each chunk only when it is about to play; six hours
 * covers any session that is not paused for hours, and a load that fails is re-signed once
 * (playback/resignOnFailure.ts).
 */

export const CATALOG_AUDIO_SCHEME = 'storage://';
export const SIGNED_URL_TTL_SECONDS = 6 * 60 * 60;
export const MIN_REMAINING_MS = 60 * 60 * 1000;

export interface CatalogAudioRef {
  bucket: string;
  key: string;
}

export function parseCatalogAudioRef(value: string): CatalogAudioRef | null {
  if (!value.startsWith(CATALOG_AUDIO_SCHEME)) return null;
  const rest = value.slice(CATALOG_AUDIO_SCHEME.length);
  const slash = rest.indexOf('/');
  if (slash <= 0 || slash === rest.length - 1) return null;
  return { bucket: rest.slice(0, slash), key: rest.slice(slash + 1) };
}

export interface SignedObject {
  path: string | null;
  signedUrl: string | null;
  error: string | null;
}

/** Signs `keys` in `bucket` for `ttlSeconds`, one result per key. Rejects if the call fails. */
export type SignBatch = (
  bucket: string,
  keys: readonly string[],
  ttlSeconds: number,
) => Promise<readonly SignedObject[]>;

interface Entry {
  url: string;
  expiresAt: number;
}

export function createCatalogAudioSigner(sign: SignBatch, now: () => number = Date.now) {
  const cache = new Map<string, Entry>();

  const fresh = (ref: string): string | undefined => {
    const entry = cache.get(ref);
    return entry && entry.expiresAt - now() > MIN_REMAINING_MS ? entry.url : undefined;
  };

  /** Catalog refs without a fresh URL, grouped by bucket as object key → ref. */
  function stale(values: readonly string[]): Map<string, Map<string, string>> {
    const byBucket = new Map<string, Map<string, string>>();
    for (const value of new Set(values)) {
      const ref = parseCatalogAudioRef(value);
      if (!ref || fresh(value)) continue;
      const keys = byBucket.get(ref.bucket) ?? new Map<string, string>();
      keys.set(ref.key, value);
      byBucket.set(ref.bucket, keys);
    }
    return byBucket;
  }

  /** The signed URL of every catalog ref in `values` that could be signed. Other values are ignored. */
  async function signAll(values: readonly string[]): Promise<Map<string, string>> {
    for (const [bucket, keys] of stale(values)) {
      const mintedAt = now();
      const results = await sign(bucket, [...keys.keys()], SIGNED_URL_TTL_SECONDS);
      for (const result of results) {
        const value = result.path === null ? undefined : keys.get(result.path);
        if (value && result.signedUrl && !result.error) {
          cache.set(value, { url: result.signedUrl, expiresAt: mintedAt + SIGNED_URL_TTL_SECONDS * 1000 });
        }
      }
    }
    const urls = new Map<string, string>();
    for (const value of values) {
      const url = fresh(value);
      if (url) urls.set(value, url);
    }
    return urls;
  }

  async function signOne(value: string): Promise<string> {
    if (!parseCatalogAudioRef(value)) throw new Error('Not a catalog audio ref');
    const url = (await signAll([value])).get(value);
    if (!url) throw new Error('Could not sign catalog audio');
    return url;
  }

  /** Drops cached URLs so the next request signs again. */
  function forget(values: readonly string[]): void {
    for (const value of values) cache.delete(value);
  }

  return { signAll, signOne, forget };
}

export type CatalogAudioSigner = ReturnType<typeof createCatalogAudioSigner>;
