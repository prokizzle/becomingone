import type { CatalogFetch } from '@prokizzle/meditation-catalog';
import { createFallbackCatalogReader } from './bundledCatalog';

// The install path needs the device's file system; these tests drive the reader. (jest.setup.ts
// stands in for expo-asset and expo-file-system.)
jest.mock('./catalogAssets.generated', () => ({ catalogDocument: {}, catalogFiles: {} }));

const BUNDLED_URL = 'file:///documents/catalog/catalog.json';
const HOST_URL = 'https://catalog.example.invalid/catalog.json';

/** A catalog document with one meditation whose audio is a relative path. */
const doc = (catalog: string, id: string) => ({
  schema: 1,
  catalog,
  generated_at: '2026-12-28T00:00:00+00:00',
  meditations: [
    {
      id,
      title: id,
      theme: 'focus',
      has_chunks: false,
      duration: 6,
      audio_url: 'audio/a.mp3',
      cover_asset: null,
      mantra: null,
      author: 'Sample',
      ambient_url: null,
      ambient_label: null,
    },
  ],
  chunks: [],
  courses: [],
  talks: [],
  course_sessions: [],
});

const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json });

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: async (key: string) => map.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

function setup(options: { url: string | null; hostFetch?: CatalogFetch }) {
  const storage = memoryStorage();
  const bundledFetch = jest.fn<ReturnType<CatalogFetch>, Parameters<CatalogFetch>>(async () => ok(doc('sample', 'bundled-one')));
  const bundledUrl = jest.fn(async () => BUNDLED_URL);
  const reader = createFallbackCatalogReader({
    url: options.url,
    name: 'mine',
    hostFetch: options.hostFetch ?? (async () => ok(doc('mine', 'host-one'))),
    bundledFetch,
    bundledUrl,
    bundledName: 'sample',
    storage,
  });
  return { reader, storage, bundledFetch, bundledUrl };
}

describe('bundled catalog reader', () => {
  test('with no catalog URL the reader reads the bundled catalog', async () => {
    const { reader, bundledFetch } = setup({ url: null });
    const catalog = await reader.read();
    expect(catalog.meditations.map((m) => m.id)).toEqual(['bundled-one']);
    expect(bundledFetch.mock.calls[0][0]).toBe(BUNDLED_URL);
    // Audio resolves beside the bundled catalog.json.
    expect(catalog.meditations[0].audio_url).toBe('file:///documents/catalog/audio/a.mp3');
  });

  test('the bundled catalog never writes the cache a configured host reads', async () => {
    const { reader, storage } = setup({ url: null });
    await reader.read();
    expect(storage.map.size).toBe(0);
  });

  test('when the configured URL fails and nothing is cached, the bundled catalog is used', async () => {
    const hostFetch = jest.fn().mockRejectedValue(new Error('offline'));
    const { reader } = setup({ url: HOST_URL, hostFetch });
    const catalog = await reader.read();
    expect(hostFetch).toHaveBeenCalledTimes(1);
    expect(catalog.meditations.map((m) => m.id)).toEqual(['bundled-one']);
  });

  test('when the configured URL fails but a cached copy exists, the cache is used', async () => {
    const storage = memoryStorage();
    const online = createFallbackCatalogReader({
      url: HOST_URL,
      name: 'mine',
      hostFetch: async () => ok(doc('mine', 'host-one')),
      bundledFetch: jest.fn(),
      bundledUrl: async () => BUNDLED_URL,
      bundledName: 'sample',
      storage,
    });
    await online.read();
    const bundledFetch = jest.fn();
    const offline = createFallbackCatalogReader({
      url: HOST_URL,
      name: 'mine',
      hostFetch: jest.fn().mockRejectedValue(new Error('offline')),
      bundledFetch,
      bundledUrl: async () => BUNDLED_URL,
      bundledName: 'sample',
      storage,
    });
    const catalog = await offline.read();
    expect(catalog.meditations.map((m) => m.id)).toEqual(['host-one']);
    expect(bundledFetch).not.toHaveBeenCalled();
  });

  test('a configured host that works is read, and not the bundled catalog', async () => {
    const { reader, bundledUrl } = setup({ url: HOST_URL });
    const catalog = await reader.read();
    expect(catalog.meditations.map((m) => m.id)).toEqual(['host-one']);
    expect(bundledUrl).not.toHaveBeenCalled();
  });

  test('the answer is kept for the run: a second read does not fetch again', async () => {
    const hostFetch = jest.fn().mockRejectedValue(new Error('offline'));
    const { reader, bundledFetch } = setup({ url: HOST_URL, hostFetch });
    await reader.read();
    await reader.read();
    expect(hostFetch).toHaveBeenCalledTimes(1);
    expect(bundledFetch).toHaveBeenCalledTimes(1);
  });

  test('when the bundled catalog cannot be read either, the read rejects', async () => {
    const reader = createFallbackCatalogReader({
      url: null,
      name: 'mine',
      hostFetch: jest.fn(),
      bundledFetch: async () => ({ ok: false, status: 404, json: async () => null }),
      bundledUrl: async () => BUNDLED_URL,
      bundledName: 'sample',
      storage: memoryStorage(),
    });
    await expect(reader.read()).rejects.toThrow('HTTP 404');
  });
});
