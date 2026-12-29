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
// The bundled sample is installed on a device's file system, which Jest has not: the real
// document is served in place of the installed folder.
jest.mock('./data/bundledCatalog', () => ({
  ...jest.requireActual('./data/bundledCatalog'),
  bundledCatalogUrl: async () => 'file:///documents/catalog/catalog.json',
  fileCatalogFetch: async () => ({
    ok: true,
    status: 200,
    json: async () => jest.requireActual('../assets/catalog/catalog.json'),
  }),
}));
jest.mock('./data/catalogAssets.generated', () => ({ catalogDocument: {}, catalogFiles: {} }));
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
  test('with no catalog URL, the bundled sample lists two courses of two lessons and two singles', async () => {
    const { content } = loadWiring();
    const courses = await content.listCourses();
    expect(courses).toHaveLength(2);
    for (const course of courses) expect(course.meditationIds).toHaveLength(2);
    expect(await content.listMeditations()).toHaveLength(6);
  });

  test('the catalog cache is kept under config.storageNamespace, and clearCatalogCache removes it', async () => {
    process.env.EXPO_PUBLIC_CATALOG_URL = 'https://catalog.example.invalid/catalog.json';
    const realFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => jest.requireActual('../assets/catalog/catalog.json'),
    })) as unknown as typeof fetch;
    const { content, clearCatalogCache } = loadWiring();
    try {
      await content.listCourses();
    } finally {
      global.fetch = realFetch;
    }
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

  test('the closing-bell switch is kept per listener under config.storageNamespace', async () => {
    const { closingBellPreference, LISTENER_ID } = loadWiring();
    expect(await closingBellPreference.load(LISTENER_ID)).toBe(true);
    await closingBellPreference.save(LISTENER_ID, false);
    expect(mockStore.get(`${config.storageNamespace}:closing-bell:${LISTENER_ID}`)).toBe('off');
    expect(await closingBellPreference.load(LISTENER_ID)).toBe(false);
  });

  test('the default session length is kept per listener under config.storageNamespace', async () => {
    const { sessionLengthPreference, LISTENER_ID } = loadWiring();
    expect(await sessionLengthPreference.load(LISTENER_ID)).toBeNull();
    await sessionLengthPreference.save(LISTENER_ID, 20);
    expect(mockStore.get(`${config.storageNamespace}:session-length:${LISTENER_ID}`)).toBe('20');
    expect(await sessionLengthPreference.load(LISTENER_ID)).toBe(20);
    // A length the config no longer offers loads as recorded.
    mockStore.set(`${config.storageNamespace}:session-length:${LISTENER_ID}`, '7');
    expect(await sessionLengthPreference.load(LISTENER_ID)).toBeNull();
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

  test('EXPO_PUBLIC_CATALOG_URL wins: an unreachable host with no cache falls back to the bundled sample', async () => {
    process.env.EXPO_PUBLIC_CATALOG_URL = 'https://catalog.example.invalid/catalog.json';
    const fetchMock = jest.fn().mockRejectedValue(new Error('offline'));
    const realFetch = global.fetch;
    global.fetch = fetchMock as unknown as typeof fetch;
    try {
      const { content } = loadWiring();
      expect((await content.listCourses()).length).toBeGreaterThan(0);
      expect(fetchMock.mock.calls[0][0]).toBe('https://catalog.example.invalid/catalog.json');
    } finally {
      global.fetch = realFetch;
    }
  });
});
