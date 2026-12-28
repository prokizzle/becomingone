// Builds the kit's pieces once for the app. Every app service (storage, fetch, foreground state)
// is passed in here; the kit libraries import none of them.
import {
  type CatalogFetch,
  catalogCacheKey,
  createCatalogContent,
  createCatalogReader,
  NO_FLOOR,
  STANDARD_FLOOR,
} from '@prokizzle/meditation-catalog';
import type { AppEnvironment, KeyValueStorage } from '@prokizzle/meditation-playback';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import config from '../meditation.config';

/** AsyncStorage as the kit's key-value storage. */
export const storage: KeyValueStorage = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
  removeItem: (key) => AsyncStorage.removeItem(key),
};

/** Foreground state and platform, from React Native's AppState and Platform. */
export const env: AppEnvironment = {
  isActive: () => {
    try {
      const state = AppState.currentState;
      return state !== 'background' && state !== 'inactive';
    } catch {
      return true;
    }
  },
  onceActive: (cb) => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      sub.remove();
      cb();
    });
  },
  nativeKeepsPendingSession: () => Platform.OS === 'ios',
};

/** The session-length rule from `config.catalog.floor`, shared by the catalog and the player. */
export const catalogFloor = config.catalog.floor === 'none' ? NO_FLOOR : STANDARD_FLOOR;

/** Where the catalog lives: the build's EXPO_PUBLIC_CATALOG_URL wins over meditation.config.js. */
const catalogUrl: string | null = process.env.EXPO_PUBLIC_CATALOG_URL ?? config.catalog.url;

// With no catalog URL the app reads the kit's sample catalog. Its audio paths resolve against
// SAMPLE_CATALOG_URL, which no host serves: the library lists, but the audio is not bundled yet.
const SAMPLE_CATALOG_NAME = 'demo';
const SAMPLE_CATALOG_URL = 'https://sample-catalog.invalid/catalog.json';
const sampleCatalogFetch: CatalogFetch = async () => {
  // A relative path, because the package's `exports` map does not list its fixtures.
  const document: unknown = require('../node_modules/@prokizzle/meditation-catalog/fixtures/catalog.json');
  return { ok: true, status: 200, json: async () => document };
};

const catalogName = catalogUrl ? config.catalog.name : SAMPLE_CATALOG_NAME;

/** The kit names its cache key; the app files it under its own namespace like every other key. */
const catalogStorageKey = (key: string): string => `${config.storageNamespace}:${key}`;
const catalogStorage = {
  getItem: (key: string) => storage.getItem(catalogStorageKey(key)),
  setItem: (key: string, value: string) => storage.setItem(catalogStorageKey(key), value),
};

export const catalogReader = createCatalogReader(
  catalogUrl
    ? { url: catalogUrl, catalog: catalogName, fetch: (url, init) => fetch(url, init), storage: catalogStorage }
    : { url: SAMPLE_CATALOG_URL, catalog: catalogName, fetch: sampleCatalogFetch, storage: catalogStorage },
);

export const content = createCatalogContent(() => catalogReader.read(), catalogFloor);

/** Forgets the saved catalog document, so the next launch reads the catalog fresh. */
export function clearCatalogCache(): Promise<void> {
  return storage.removeItem(catalogStorageKey(catalogCacheKey(catalogName)));
}
