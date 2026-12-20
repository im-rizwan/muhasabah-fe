import { execFileSync } from 'child_process';
import { isProd } from './target';

/**
 * Runs SQL against the backend's test database and returns the trimmed text.
 * With E2E_DATABASE_URL set (CI, or a local Postgres) it uses psql directly;
 * otherwise it goes through the backend's test container (muhasabah-test-db).
 */
export function querySql(sql: string): string {
  // Production's database is never read: the codes come from the test account's inbox (e2e/prod-account.e2e.test.ts)
  if (isProd) throw new Error('[e2e prod] the database helpers (querySql, latestOtp) never run with E2E_TARGET=prod');
  const url = process.env.E2E_DATABASE_URL;
  const out = url
    ? execFileSync('psql', [url, '-tAc', sql])
    : execFileSync('docker', ['exec', 'muhasabah-test-db', 'psql', '-U', 'test_user', '-d', 'muhasabah_test', '-tAc', sql]);
  return out.toString().trim();
}

/** Latest unused code from the test database (the backend stores codes in plain text in test mode). */
export function latestOtp(email: string, purpose: string): string {
  if (isProd) throw new Error('[e2e prod] latestOtp never runs with E2E_TARGET=prod: production\'s codes go to the test account\'s inbox');
  const safe = (s: string) => s.replace(/'/g, "''");
  const code = querySql(`SELECT ot.token FROM "OtpToken" ot JOIN "User" u ON ot."userId" = u.id
    WHERE u.email = '${safe(email)}' AND ot.purpose = '${safe(purpose)}' AND ot."isUsed" = false AND ot."expiresAt" > NOW()
    ORDER BY ot."createdAt" DESC LIMIT 1`);
  if (!/^\d{6}$/.test(code)) throw new Error(`No ${purpose} code for ${email}`);
  return code;
}
