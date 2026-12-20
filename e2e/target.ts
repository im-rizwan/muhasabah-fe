/**
 * Where the e2e tests run.
 *
 * - Local (the default): a backend in test mode with its database at hand. Each
 *   suite opens its own fresh account, reading the emailed code from the
 *   database, and may delete it at the end.
 * - Production (`E2E_TARGET=prod`, `npm run e2e:prod`, docs/ARCHITECTURE.md ›
 *   "The contract against production"): a deployed
 *   backend at E2E_API_URL, with one long-lived test account whose sign-in
 *   comes from the environment (never from the repo). Nothing reads the
 *   database, requests are paced (node-adapter.ts), nothing deletes the account
 *   or changes its email, and steps that need an emailed code or a fresh
 *   account are skipped, their titles saying why (`itLocal`, `describeLocalOnly`).
 */
export const isProd = process.env.E2E_TARGET === 'prod';

/**
 * Production: whether an address looks like a throwaway test account, with
 * "+muhasabahtest" or "+test" before the @ (name+muhasabahtest@example.com).
 * jest.config.js holds the same check, to stop before any suite starts.
 */
export function looksLikeTestAccount(email: string): boolean {
  const at = email.indexOf('@');
  if (at <= 0 || at !== email.lastIndexOf('@') || at === email.length - 1) return false;
  return /\+(muhasabah)?test/i.test(email.slice(0, at));
}

/**
 * Production: why the run must not go on with this account, or null. The
 * suites overwrite the account's profile and prayer settings, log on past
 * days and sign out every device, so they run only on a separate test account
 * whose address says so, unless E2E_PROD_ALLOW_ANY_ACCOUNT=yes.
 */
export function prodAccountProblem(): string | null {
  if (!isProd) return null;
  const email = process.env.E2E_EMAIL ?? '';
  if (!email) return 'E2E_TARGET=prod needs E2E_EMAIL, the test account\'s address (also when signing in with tokens alone)';
  if (process.env.E2E_PROD_ALLOW_ANY_ACCOUNT === 'yes') return null;
  if (looksLikeTestAccount(email)) return null;
  return (
    'E2E_TARGET=prod refuses to run: E2E_EMAIL does not look like a test account. The suites overwrite the ' +
    "account's profile and prayer settings, write logs on past days and sign out every device, so use a separate " +
    'account whose address has "+muhasabahtest" or "+test" before the @ (for example name+muhasabahtest@example.com), ' +
    'or set E2E_PROD_ALLOW_ANY_ACCOUNT=yes if this account is a throwaway.'
  );
}

/**
 * Production: the least time between two requests. The backend allows each
 * signed-in account 600 requests per 15 minutes (src/core/middleware/rate-limiters.ts);
 * 2 s apart is at most 450.
 */
export const prodPaceMs = Number(process.env.E2E_PACE_MS) || 2000;

/** `it` locally; in production the test is skipped, its title saying why. */
export function itLocal(reason: string): (name: string, fn: jest.ProvidesCallback) => void {
  return isProd ? (name, fn) => it.skip(`${name} [skipped in production: ${reason}]`, fn) : (name, fn) => it(name, fn);
}

/** `describe` locally; in production the whole block is skipped, its title saying why. */
export function describeLocalOnly(name: string, reason: string, fn: () => void): void {
  if (isProd) describe.skip(`${name} [skipped in production: ${reason}]`, fn);
  else describe(name, fn);
}
