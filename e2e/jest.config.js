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
// The same check as e2e/target.ts › prodAccountProblem (which the node adapter applies to every request), before any suite starts
if (prod && process.env.E2E_PROD_ALLOW_ANY_ACCOUNT !== 'yes') {
  const email = process.env.E2E_EMAIL ?? '';
  const at = email.indexOf('@');
  const testLike = at > 0 && at === email.lastIndexOf('@') && at < email.length - 1 && /\+(muhasabah)?test/i.test(email.slice(0, at));
  if (!testLike) {
    throw new Error(
      'E2E_TARGET=prod refuses to run: E2E_EMAIL is missing or does not look like a test account. The suites overwrite the ' +
        "account's profile and prayer settings, write logs on past days and sign out every device, so use a separate account " +
        'whose address has "+muhasabahtest" or "+test" before the @ (for example name+muhasabahtest@example.com), or set ' +
        'E2E_PROD_ALLOW_ANY_ACCOUNT=yes if this account is a throwaway (docs/ARCHITECTURE.md › "The contract against production").'
    );
  }
}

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
