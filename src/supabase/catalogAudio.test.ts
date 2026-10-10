import {
  MIN_REMAINING_MS,
  SIGNED_URL_TTL_SECONDS,
  createCatalogAudioSigner,
  parseCatalogAudioRef,
  type SignBatch,
} from './catalogAudio';

const REF_A = 'storage://shanks-content/shanks/a.mp3';
const REF_B = 'storage://shanks-content/shanks/b.mp3';

function fakeSigner() {
  let minted = 0;
  const calls: { bucket: string; keys: string[]; ttl: number }[] = [];
  const sign: SignBatch = async (bucket, keys, ttl) => {
    calls.push({ bucket, keys: [...keys], ttl });
    return keys.map(key =>
      key.endsWith('missing.mp3')
        ? { path: key, signedUrl: null, error: 'Object not found' }
        : { path: key, signedUrl: `https://x.test/sign/${bucket}/${key}?token=t${++minted}`, error: null },
    );
  };
  return { sign, calls };
}

describe('parseCatalogAudioRef (SAT-126)', () => {
  it('reads the bucket and object key of a private catalog object', () => {
    expect(parseCatalogAudioRef(REF_A)).toEqual({ bucket: 'shanks-content', key: 'shanks/a.mp3' });
  });
  it('leaves every other audio value to the existing resolvers', () => {
    for (const other of ['https://x.test/a.mp3', 'meditations/chunks/a.mp3', 'storage://', 'storage://bucket-only', 'storage:///key.mp3', '']) {
      expect(parseCatalogAudioRef(other)).toBeNull();
    }
  });
});

describe('createCatalogAudioSigner', () => {
  it('signs every ref of a bucket in one call, for six hours', async () => {
    const { sign, calls } = fakeSigner();
    const signer = createCatalogAudioSigner(sign, () => 0);
    const urls = await signer.signAll([REF_A, REF_B, 'https://x.test/plain.mp3']);
    expect(calls).toEqual([{ bucket: 'shanks-content', keys: ['shanks/a.mp3', 'shanks/b.mp3'], ttl: SIGNED_URL_TTL_SECONDS }]);
    expect(SIGNED_URL_TTL_SECONDS).toBe(6 * 60 * 60);
    expect(urls.get(REF_A)).toMatch(/token=t\d$/);
    expect(urls.has('https://x.test/plain.mp3')).toBe(false);
  });

  it('reuses a URL while more than an hour is left, so the audio cache keeps hitting', async () => {
    let now = 0;
    const { sign, calls } = fakeSigner();
    const signer = createCatalogAudioSigner(sign, () => now);
    const first = (await signer.signAll([REF_A])).get(REF_A);
    now = SIGNED_URL_TTL_SECONDS * 1000 - MIN_REMAINING_MS - 1;
    expect((await signer.signAll([REF_A])).get(REF_A)).toBe(first);
    expect(calls).toHaveLength(1);
    now += 2;
    expect((await signer.signAll([REF_A])).get(REF_A)).not.toBe(first);
    expect(calls).toHaveLength(2);
  });

  it('signs again after forget, which a failed load uses to re-sign once', async () => {
    const { sign, calls } = fakeSigner();
    const signer = createCatalogAudioSigner(sign, () => 0);
    const first = await signer.signOne(REF_A);
    signer.forget([REF_A]);
    expect(await signer.signOne(REF_A)).not.toBe(first);
    expect(calls).toHaveLength(2);
  });

  it('leaves out an object it could not sign, and signOne rejects for it', async () => {
    const { sign } = fakeSigner();
    const signer = createCatalogAudioSigner(sign, () => 0);
    const missing = 'storage://shanks-content/shanks/missing.mp3';
    expect((await signer.signAll([REF_A, missing])).has(missing)).toBe(false);
    await expect(signer.signOne(missing)).rejects.toThrow('Could not sign catalog audio');
    await expect(signer.signOne('https://x.test/plain.mp3')).rejects.toThrow('Not a catalog audio ref');
  });

  it('caches nothing when the batch call itself fails', async () => {
    let fail = true;
    const signer = createCatalogAudioSigner(async (_b, keys) => {
      if (fail) throw new Error('network');
      return keys.map(key => ({ path: key, signedUrl: `https://x.test/${key}?token=ok`, error: null }));
    }, () => 0);
    await expect(signer.signAll([REF_A])).rejects.toThrow('network');
    fail = false;
    expect(await signer.signOne(REF_A)).toBe('https://x.test/shanks/a.mp3?token=ok');
  });
});

describe('createCatalogAudioSigner, edges', () => {
  it('ignores a result with no path, and runs on the real clock by default', async () => {
    const signer = createCatalogAudioSigner(async () => [{ path: null, signedUrl: 'https://x.test/stray', error: null }]);
    expect((await signer.signAll([REF_A])).size).toBe(0);
  });
});
