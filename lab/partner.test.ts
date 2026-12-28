/** Another phone of the same person, as the tests know it: whatever QR text is put into /tmp/lab/qr.txt, it lets in. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { authApi } from '@/api/auth';
import { http, setSessionExpiredHandler } from '@/api/client';
import { vaultApi } from '@/api/vault';
import { clock, Device } from '@/ledger/__testutils__/device';
import { tokenStore } from '@/services/tokens';
import { readScan } from '@/vault/codes';
import type { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { nodeHttpAdapter } from '../e2e/node-adapter';
jest.mock('@/constants/config', () => ({ Config: { apiUrl: 'http://localhost:3611/api/v1', appEnv: 'test', sentryDsn: '' } }));
jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => 'Muhasabah/1.0 (iPhone; iOS 18)' }));
jest.mock('@/services/secure-storage', () => {
  const store = new Map<string, string>();
  return { secureStorage: { get: async (k: string) => store.get(k) ?? null, set: async (k: string, v: string) => void store.set(k, v), remove: async (k: string) => void store.delete(k) } };
});
const EMAIL = 'partner@example.org', PASSWORD = 'Quiet-dawn24';
const sql = (text: string) => execFileSync('psql', ['-At', process.env.LAB_DB!, '-c', text], { encoding: 'utf8' }).trim();
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
it('lets in whoever shows a code', async () => {
  jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'queueMicrotask', 'performance', 'hrtime'] });
  clock.now = Date.now();
  http.defaults.adapter = nodeHttpAdapter;
  setSessionExpiredHandler(null);
  await authApi.register(EMAIL, PASSWORD);
  let code = '';
  while (!/^\d{6}$/.test(code)) { await pause(200); code = sql('SELECT code_hash FROM accounts.newcomer ORDER BY created_at DESC LIMIT 1'); }
  await authApi.verifyEmail(EMAIL, code);
  await tokenStore.set((await authApi.login(EMAIL, PASSWORD)).tokens);
  const phone = await new Device({ api: vaultApi } as unknown as FakeAccount, false).open();
  (phone.keep as unknown as { account: { email: string } }).account.email = EMAIL;
  await phone.pray('FAJR');
  await phone.keep.send();
  writeFileSync('/tmp/lab/partner.txt', 'here');
  while (!existsSync('/tmp/lab/stop')) {
    await pause(200);
    if (!existsSync('/tmp/lab/qr.txt')) continue;
    const text = readFileSync('/tmp/lab/qr.txt', 'utf8').trim();
    rmSync('/tmp/lab/qr.txt');
    const read = readScan(text);
    let said: string;
    try {
      if (!read.ok) throw new Error(`not a code: ${read.why}`);
      const who = await phone.keep.lookAt(read.publicKey);
      await pause(3000); // so that "Now say yes on your phone" can be seen
      await phone.keep.confirm(PASSWORD);
      await phone.keep.letIn(read.publicKey);
      said = `let in ${JSON.stringify(who)}`;
    } catch (e) {
      said = `failed ${String(e)} ${(e as { code?: string }).code ?? ''}`;
    }
    writeFileSync('/tmp/lab/partner.txt', said);
  }
});
