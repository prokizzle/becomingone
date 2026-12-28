/**
 * Two projects:
 *   - unit: the pure TypeScript tests (`*.test.ts`), jsdom with babel-jest, as before.
 *   - components: React Native component and route tests (`*.test.tsx`) on the jest-expo iOS
 *     preset, which handles React Native's Flow sources. They render with react-test-renderer
 *     (already a devDependency) through src/testing/render.testutil.tsx; @testing-library/react-native
 *     v14 needs the `test-renderer` peer, which is not in the lockfile (BOI-33).
 */
const moduleNameMapper = {
  '^@/(.*)$': '<rootDir>/$1',
  // src/supabase/config.ts imports react-native-url-polyfill/auto at module
  // load; the real module reads react-native's Platform.Version (undefined
  // under Jest) and throws. jsdom already provides a global URL, so map the
  // auto-polyfill to a no-op. Only affects tests that transitively load config.
  '^react-native-url-polyfill/auto$': '<rootDir>/__mocks__/react-native-url-polyfill-auto.js',
};

/** @type {import('jest').Config} */
module.exports = {
  projects: [
    {
      displayName: 'unit',
      testEnvironment: 'jsdom',
      transform: {
        '^.+\\.(js|jsx|ts|tsx)$': ['babel-jest', { rootMode: 'upward', plugins: ['@babel/plugin-transform-dynamic-import'] }],
      },
      transformIgnorePatterns: [],
      moduleNameMapper,
      setupFiles: ['./jest.setup.ts'],
      testMatch: ['**/*.test.ts'],
    },
    {
      displayName: 'components',
      preset: 'jest-expo/ios',
      moduleNameMapper,
      setupFiles: ['./jest.setup.ts'],
      // Route tests live under src/routes/: a test file under app/ would itself become a route.
      testMatch: ['<rootDir>/src/**/*.test.tsx'],
    },
  ],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.test.*',
    '!src/**/*.testutil.*',
    // Supabase network glue is integration-shaped (native client construction +
    // module-load env throw), not pure units — tested via the typed mappers and
    // manual smoke. Mirrors goodparts excluding src/supabase/config.ts.
    '!src/supabase/config.ts',
    '!src/supabase/content.ts',
    '!src/supabase/reflections.ts',
    '!src/supabase/auth.ts',
  ],
  coverageThreshold: {
    global: {
      statements: 14,
      branches: 12,
      functions: 11,
      lines: 13,
    },
    // The account folder: Start fresh on this phone.
    './src/account/': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/screens/Settings.tsx': { statements: 100, branches: 100, functions: 100, lines: 100 },
    // The practice-log switch and the device log: practice data stays on the phone.
    './src/practiceLog/': { statements: 100, branches: 100, functions: 100, lines: 100 },
  },
};
