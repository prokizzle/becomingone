// Jest setup for both projects.

// Define the React Native `__DEV__` global: modules that reach react-native/index.js read it at
// load time. Metro injects it in the app.
(globalThis as { __DEV__?: boolean }).__DEV__ ??= false;

// App identity comes from the native Expo manifest in an installed app.
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: {} } }));

// expo-crypto needs the native runtime (its import reaches expo-modules-core's EventEmitter). The
// playback manager mints ids with it, so a fixed id stands in; a test that needs
// its own overrides this with its own jest.mock.
jest.mock('expo-crypto', () => ({ randomUUID: () => 'test-uuid' }));

// The two native kit modules call requireNativeModule when imported, which throws under Jest.
// A test that drives them overrides these with its own jest.mock.
jest.mock('@prokizzle/expo-meditation-player', () => ({
  MeditationPlayer: {
    mount: jest.fn(async () => undefined),
    dismiss: jest.fn(),
    open: jest.fn(),
    close: jest.fn(),
    setProgress: jest.fn(),
    setBottomOffset: jest.fn(),
    addStateListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));
jest.mock('@prokizzle/expo-meditation-audio', () => ({
  MeditationAudio: {
    prepare: jest.fn(async () => undefined),
    play: jest.fn(async () => undefined),
    pause: jest.fn(),
    stop: jest.fn(async () => undefined),
    seek: jest.fn(),
    requestHealthAuthorization: jest.fn(async () => false),
    startAmbient: jest.fn(async () => undefined),
    stopAmbient: jest.fn(async () => undefined),
    setAmbientVolume: jest.fn(),
    addProgressListener: jest.fn(() => ({ remove: jest.fn() })),
    addStateListener: jest.fn(() => ({ remove: jest.fn() })),
    addFinishedListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

// The bundled sample catalog is installed on the device's file system from bundled assets, which
// need native modules. A test of the install path overrides these with its own jest.mock.
jest.mock('expo-asset', () => ({ Asset: { fromModule: jest.fn() } }));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: { document: 'documents' } }));
jest.mock('./src/data/catalogAssets.generated', () => ({ catalogDocument: {}, catalogFiles: {} }));
