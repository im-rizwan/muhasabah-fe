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
  // The phone config skips *.web.test files; here they are the point
  testPathIgnorePatterns: base.testPathIgnorePatterns.filter((p) => !p.includes('web')),
  // Web-specific tests, plus the route walks re-run on the web build
  testMatch: ['**/__tests__/**/*.web.test.ts?(x)', '<rootDir>/src/smoke/__tests__/walk.*.test.tsx'],
};
