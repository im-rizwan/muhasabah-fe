/**
 * The web build's tests: the app rendered as react-native-web renders it in a
 * browser, so platform files (*.web.tsx) and web-gated code are what run.
 * `npm run test:web`. The phone suite (`npm test`) is unchanged.
 */
const base = require('./package.json').jest;

module.exports = {
  ...base,
  preset: 'jest-expo/web',
  displayName: 'web',
  setupFiles: ['<rootDir>/jest.web.setup.js'],
  // Stylesheets that libraries import on the web (expo-router's native tabs) mean nothing to jsdom
  // The presets now point react-native at its web build while compiling, which jest.requireActual never sees
  moduleNameMapper: { ...(base.moduleNameMapper ?? {}), '^react-native$': 'react-native-web', '\\.css$': '<rootDir>/jest.web.style-stub.js' },
  // The phone config skips *.web.test files; here they are the point
  testPathIgnorePatterns: base.testPathIgnorePatterns.filter((p) => !p.includes('web')),
  // A file's first page draws the whole app once: a busy CI machine can take longer than Jest's 5 s
  testTimeout: 20_000,
  // Web-specific tests, including the route walks on the web build (src/smoke/__tests__/walk-*.web.test.tsx)
  testMatch: ['**/__tests__/**/*.web.test.ts?(x)'],
};
