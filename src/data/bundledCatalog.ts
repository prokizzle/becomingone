// The sample catalog the template ships inside the app, so a first launch with no network (or no
// catalog URL) still has something to read and play. Metro renames bundled assets, so the folder
// is rebuilt on the device as Meditation Studio writes it (catalog.json beside
// audio/<sha256>.mp3), and the catalog reader reads it from a file:// URL exactly as it reads an
// https host. Regenerate the folder with scripts/gen-sample-catalog.mjs.
import {
  type CatalogFetch,
  type CatalogReader,
  type CatalogStorage,
  createCatalogReader,
} from '@prokizzle/meditation-catalog';
import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { catalogDocument, catalogFiles } from './catalogAssets.generated';

/** The bundled document's `catalog` field, which gen-sample-catalog.mjs writes. */
export const BUNDLED_CATALOG_NAME = 'sample';

/** Copies one bundled file to its catalog-relative path, unless the hash-named file is already there. */
async function installFile(catalogDir: Directory, relativePath: string, moduleId: number): Promise<void> {
  const target = new File(catalogDir, relativePath);
  if (target.exists) return;
  const asset = await Asset.fromModule(moduleId).downloadAsync();
  if (!asset.localUri) throw new Error(`bundled catalog: ${relativePath} has no local file`);
  target.parentDirectory.create({ intermediates: true, idempotent: true });
  await new File(asset.localUri).copy(target, { overwrite: true });
}

/** Writes the bundled catalog folder into the app's documents and returns catalog.json's file:// URL. */
async function installBundledCatalog(): Promise<string> {
  const catalogDir = new Directory(Paths.document, 'catalog');
  catalogDir.create({ intermediates: true, idempotent: true });
  await Promise.all(Object.entries(catalogFiles).map(([path, moduleId]) => installFile(catalogDir, path, moduleId)));
  const document = new File(catalogDir, 'catalog.json');
  // File.write is asynchronous; answering the URL before it lands would let the first read find no file.
  await document.write(JSON.stringify(catalogDocument));
  return document.uri;
}

let installed: Promise<string> | null = null;

/**
 * The installed sample catalog's file:// URL, with its audio beside it. Installs on first use and
 * answers the same promise after; an install that failed is tried again on the next call.
 */
export function bundledCatalogUrl(): Promise<string> {
  installed ??= installBundledCatalog().catch((err: unknown) => {
    installed = null;
    throw err;
  });
  return installed;
}

/** The reader's fetch for file:// URLs (React Native's fetch does not read local files on Android). */
export const fileCatalogFetch: CatalogFetch = async (url) => {
  const file = new File(url);
  if (!file.exists) return { ok: false, status: 404, json: async () => null };
  const text = await file.text();
  return { ok: true, status: 200, json: async () => JSON.parse(text) };
};

export interface FallbackCatalogDeps {
  /** The configured catalog URL, or null to read the bundled catalog only. */
  url: string | null;
  /** The configured catalog's name: what its document must say, and what its cache entry is keyed by. */
  name: string;
  hostFetch: CatalogFetch;
  /** How file:// URLs are read; `fileCatalogFetch` on a device. */
  bundledFetch: CatalogFetch;
  /** Where the bundled catalog lives; `bundledCatalogUrl` on a device. */
  bundledUrl: () => Promise<string>;
  bundledName: string;
  storage: CatalogStorage;
}

/**
 * A catalog reader that never leaves the library empty: it reads the configured URL (its cache
 * when the host is unreachable) and, when that fails and nothing is cached, the bundled sample
 * catalog. With no URL it reads the bundled catalog only. The bundled catalog gets no storage: its
 * relative paths would be cached and later resolved against the configured host. The answer is
 * kept for the run, like the kit reader's, so a dead host is tried once, not on every read.
 */
export function createFallbackCatalogReader(deps: FallbackCatalogDeps): CatalogReader {
  const noStorage: CatalogStorage = { getItem: async () => null, setItem: async () => undefined };
  const host =
    deps.url === null
      ? null
      : createCatalogReader({ url: deps.url, catalog: deps.name, fetch: deps.hostFetch, storage: deps.storage });
  const readBundled: CatalogReader['read'] = async () =>
    createCatalogReader({
      url: await deps.bundledUrl(),
      catalog: deps.bundledName,
      fetch: deps.bundledFetch,
      storage: noStorage,
    }).read();
  let inFlight: ReturnType<CatalogReader['read']> | null = null;
  const readOnce = async () => {
    if (host === null) return readBundled();
    try {
      return await host.read();
    } catch {
      return readBundled();
    }
  };
  return {
    read() {
      inFlight ??= readOnce().catch((err: unknown) => {
        inFlight = null;
        throw err;
      });
      return inFlight;
    },
  };
}
