import config from '../meditation.config';

const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStore.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      mockStore.set(key, value);
    },
    removeItem: async (key: string) => {
      mockStore.delete(key);
    },
  },
}));
jest.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: jest.fn() },
  Platform: { OS: 'ios' },
}));

// Each test loads wiring fresh, so the env var and config are read again.
function loadWiring(): typeof import('./wiring') {
  let wiring: typeof import('./wiring') | undefined;
  jest.isolateModules(() => {
    wiring = require('./wiring');
  });
  if (!wiring) throw new Error('wiring did not load');
  return wiring;
}

beforeEach(() => {
  mockStore.clear();
  delete process.env.EXPO_PUBLIC_CATALOG_URL;
});

describe('wiring', () => {
  test('with no catalog URL, the sample catalog lists meditations and courses', async () => {
    const { content } = loadWiring();
    expect((await content.listMeditations()).length).toBeGreaterThan(0);
    expect((await content.listCourses()).length).toBeGreaterThan(0);
  });

  test('the catalog cache is kept under config.storageNamespace, and clearCatalogCache removes it', async () => {
    const { content, clearCatalogCache } = loadWiring();
    await content.listCourses();
    const catalogKeys = () => [...mockStore.keys()].filter((key) => key.includes('catalog'));
    expect(catalogKeys()).toHaveLength(1);
    expect(catalogKeys()[0].startsWith(`${config.storageNamespace}:`)).toBe(true);
    await clearCatalogCache();
    expect(catalogKeys()).toHaveLength(0);
  });

  test('every key the app writes starts with config.storageNamespace, the playback store included', async () => {
    const { content, playbackStore } = loadWiring();
    await content.listCourses();
    playbackStore.setState({ lastProgressByLesson: { l1: 0.5 } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect([...mockStore.keys()]).toContain(`${config.storageNamespace}:playback`);
    for (const key of mockStore.keys()) expect(key.startsWith(`${config.storageNamespace}:`)).toBe(true);
  });

  test('storage passes through to AsyncStorage', async () => {
    const { storage } = loadWiring();
    await storage.setItem('k', 'v');
    expect(await storage.getItem('k')).toBe('v');
    await storage.removeItem('k');
    expect(await storage.getItem('k')).toBeNull();
  });

  test('env reports the foreground and that iOS keeps a pending session', () => {
    const { env } = loadWiring();
    expect(env.isActive()).toBe(true);
    expect(env.nativeKeepsPendingSession()).toBe(true);
  });

  test('EXPO_PUBLIC_CATALOG_URL wins: an unreachable host with no cache is an error, not the sample', async () => {
    process.env.EXPO_PUBLIC_CATALOG_URL = 'https://catalog.example.invalid/catalog.json';
    const fetchMock = jest.fn().mockRejectedValue(new Error('offline'));
    const realFetch = global.fetch;
    global.fetch = fetchMock as unknown as typeof fetch;
    try {
      const { content } = loadWiring();
      await expect(content.listCourses()).rejects.toThrow('offline');
      expect(fetchMock.mock.calls[0][0]).toBe('https://catalog.example.invalid/catalog.json');
    } finally {
      global.fetch = realFetch;
    }
  });
});
