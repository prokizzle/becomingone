/**
 * Two projects:
 *   - unit: the pure TypeScript tests (`*.test.ts`), jsdom with babel-jest, as before.
 *   - components: React Native component and route tests (`*.test.tsx`) on the jest-expo iOS
 *     preset, which handles React Native's Flow sources. They render with react-test-renderer
 *     (already a devDependency) through src/testing/render.testutil.tsx; @testing-library/react-native
 *     v14 needs the `test-renderer` peer, which is not in the lockfile.
 */
const moduleNameMapper = {
  '^@/(.*)$': '<rootDir>/$1',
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
  // V8 coverage: the Babel instrumenter fails on files no test loads (the unit project's dynamic-import
  // plugin needs a modules transform) and reports them as empty.
  coverageProvider: 'v8',
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.test.*',
    '!src/**/*.testutil.*',
  ],
  coverageThreshold: {
    global: {
      statements: 14,
      branches: 12,
      functions: 11,
      lines: 13,
    },
    './src/screens/Settings.tsx': { statements: 100, branches: 100, functions: 100, lines: 100 },
    // The practice-log switch and the device log: practice data stays on the phone.
    './src/practiceLog/': { statements: 100, branches: 100, functions: 100, lines: 100 },
  },
};
