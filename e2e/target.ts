/**
 * Where the e2e tests run.
 *
 * - Local (the default): a backend in test mode with its database at hand. Each
 *   suite opens its own fresh account, reading the emailed code from the
 *   database, and may delete it at the end.
 * - Production (`E2E_TARGET=prod`, `npm run e2e:prod`, docs/E2E.md): a deployed
 *   backend at E2E_API_URL, with one long-lived test account whose sign-in
 *   comes from the environment (never from the repo). Nothing reads the
 *   database, requests are paced (node-adapter.ts), nothing deletes the account
 *   or changes its email, and steps that need an emailed code or a fresh
 *   account are skipped, their titles saying why (`itLocal`, `describeLocalOnly`).
 */
export const isProd = process.env.E2E_TARGET === 'prod';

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
