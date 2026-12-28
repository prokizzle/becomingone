// Builds the kit's pieces once for the app: the catalog reader and content, the persisted playback
// store, and the playback manager over the native audio module. Every app service (storage,
// fetch, foreground state) is passed in here; the kit libraries import none of them.
import { MeditationAudio } from '@prokizzle/expo-meditation-audio';
import {
  type CatalogFetch,
  catalogCacheKey,
  createCatalogContent,
  createCatalogReader,
  NO_FLOOR,
  STANDARD_FLOOR,
} from '@prokizzle/meditation-catalog';
import {
  type AppEnvironment,
  createPlaybackManager,
  createPlaybackStore,
  forgetPlayback,
  type KeyValueStorage,
} from '@prokizzle/meditation-playback';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { AppState, Platform } from 'react-native';
import config from '../meditation.config';
import { playerDock } from './player/dock';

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

/** The kit names its own keys; the app files them under its namespace like every other key. */
const namespacedKey = (key: string): string => `${config.storageNamespace}:${key}`;
const namespacedStorage: KeyValueStorage = {
  getItem: (key) => storage.getItem(namespacedKey(key)),
  setItem: (key, value) => storage.setItem(namespacedKey(key), value),
  removeItem: (key) => storage.removeItem(namespacedKey(key)),
};

export const catalogReader = createCatalogReader(
  catalogUrl
    ? { url: catalogUrl, catalog: catalogName, fetch: (url, init) => fetch(url, init), storage: namespacedStorage }
    : { url: SAMPLE_CATALOG_URL, catalog: catalogName, fetch: sampleCatalogFetch, storage: namespacedStorage },
);

export const content = createCatalogContent(() => catalogReader.read(), catalogFloor);

/** Forgets the saved catalog document, so the next launch reads the catalog fresh. */
export function clearCatalogCache(): Promise<void> {
  return storage.removeItem(namespacedKey(catalogCacheKey(catalogName)));
}

/** The playback store, persisted under the app's namespace. */
export const playbackStore = createPlaybackStore(storage, { key: `${config.storageNamespace}:playback` });

// No reporter: playback errors go nowhere. Pass one (an error reporter) to see them.
export const playbackManager = createPlaybackManager({
  engine: MeditationAudio,
  store: playbackStore,
  // The health prompt keeps whether it asked, and its pending sessions, here.
  storage: namespacedStorage,
  env,
  randomId: randomUUID,
});

/**
 * Forgets everything playback keeps (the session, where each meditation stopped) and takes the
 * native player off screen. For Start fresh.
 */
export async function clearPlayback(): Promise<void> {
  try {
    await forgetPlayback(playbackManager, playbackStore, (event, error) => console.warn(`[reset] ${event}`, error));
  } finally {
    playerDock.dismiss();
  }
}
