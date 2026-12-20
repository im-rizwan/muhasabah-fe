/**
 * End-to-end API tests against a local backend in test mode:
 *   cd muhasabah-backend/tests && docker compose -f docker-compose.test.yml up -d --wait
 *   cd .. && set -a && . tests/.env.test && set +a && npx prisma migrate deploy && npx prisma db seed && npx tsx src/server.ts
 * then: npm run test:e2e
 *
 * Against production instead (E2E_TARGET=prod, docs/ARCHITECTURE.md › The
 * contract against production): npm run e2e:prod. Requests are paced, so its
 * tests get longer.
 */
const prod = process.env.E2E_TARGET === 'prod';
if (prod && !process.env.E2E_API_URL) throw new Error('E2E_TARGET=prod needs E2E_API_URL (the deployed API, ending in /api/v1)');

module.exports = {
  preset: 'jest-expo',
  rootDir: '..',
  testMatch: ['<rootDir>/e2e/**/*.e2e.test.ts'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testTimeout: prod ? 30 * 60_000 : 30000,
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg|zustand)',
  ],
};
