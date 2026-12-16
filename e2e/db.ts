import { execFileSync } from 'child_process';

/**
 * Runs SQL against the backend's test database and returns the trimmed text.
 * With E2E_DATABASE_URL set (CI, or a local Postgres) it uses psql directly;
 * otherwise it goes through the backend's test container (muhasabah-test-db).
 */
export function querySql(sql: string): string {
  const url = process.env.E2E_DATABASE_URL;
  const out = url
    ? execFileSync('psql', [url, '-tAc', sql])
    : execFileSync('docker', ['exec', 'muhasabah-test-db', 'psql', '-U', 'test_user', '-d', 'muhasabah_test', '-tAc', sql]);
  return out.toString().trim();
}

/** Latest unused code from the test database (the backend stores codes in plain text in test mode). */
export function latestOtp(email: string, purpose: string): string {
  const safe = (s: string) => s.replace(/'/g, "''");
  const code = querySql(`SELECT ot.token FROM "OtpToken" ot JOIN "User" u ON ot."userId" = u.id
    WHERE u.email = '${safe(email)}' AND ot.purpose = '${safe(purpose)}' AND ot."isUsed" = false AND ot."expiresAt" > NOW()
    ORDER BY ot."createdAt" DESC LIMIT 1`);
  if (!/^\d{6}$/.test(code)) throw new Error(`No ${purpose} code for ${email}`);
  return code;
}
