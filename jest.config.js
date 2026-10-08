/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'jsdom',
  transform: {
    '^.+\\.(js|jsx|ts|tsx)$': ['babel-jest', { rootMode: 'upward', plugins: ['@babel/plugin-transform-dynamic-import'] }],
  },
  transformIgnorePatterns: [],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
    // src/supabase/config.ts imports react-native-url-polyfill/auto at module
    // load; the real module reads react-native's Platform.Version (undefined
    // under Jest) and throws. jsdom already provides a global URL, so map the
    // auto-polyfill to a no-op. Only affects tests that transitively load config.
    '^react-native-url-polyfill/auto$': '<rootDir>/__mocks__/react-native-url-polyfill-auto.js',
  },
  setupFiles: ['./jest.setup.ts'],
  testMatch: ['**/*.test.ts', '**/*.test.tsx'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.test.*',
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
    // The Shanks session bind (GOO-1009): pure modules, held to 100% like GoodParts' copies.
    './src/navigation/launchAuth.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/supabase/jwtClaims.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/supabase/launchBind.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/supabase/sessionBind.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/supabase/shanksSessionBind.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/supabase/signInActivity.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    // The Sentry content scrubber and its wiring (BOI-25), held to 100% like the GoodParts copy.
    './src/observability/': {
      statements: 100,
      branches: 100,
      functions: 100,
      lines: 100,
    },
  },
};
