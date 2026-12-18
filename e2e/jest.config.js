/**
 * End-to-end API tests against a local backend in test mode:
 *   cd muhasabah-backend/tests && docker compose -f docker-compose.test.yml up -d --wait
 *   cd .. && set -a && . tests/.env.test && set +a && npx prisma migrate deploy && npx prisma db seed && npx tsx src/server.ts
 * then: npm run test:e2e
 */
module.exports = {
  preset: 'jest-expo',
  rootDir: '..',
  testMatch: ['<rootDir>/e2e/**/*.e2e.test.ts'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testTimeout: 30000,
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg|zustand)',
  ],
};
