import { __takeContractViolationsForTests } from '@/api/validation';

/**
 * Every test fails on an API answer that broke the response contract
 * (src/api/validation.ts), even when the code under test caught the error,
 * e.g. the outbox treating it as a failed write.
 */
afterEach(() => {
  const seen = __takeContractViolationsForTests();
  if (seen.length) throw new Error(`API answers broke the contract:\n\n${seen.map((e) => e.message).join('\n\n')}`);
});

// The phone's database is native code. Tests that need records give their own shelf (ledger/keep.ts)
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: () => Promise.reject(new Error('No database in tests')), deleteDatabaseAsync: () => Promise.resolve() }));
