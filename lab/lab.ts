/** For the lab only: makes an account, uses the app and says what it has, all with the app's own code. Asked by ?lab=… in the app's address. */
import { Linking } from 'react-native';
import { authApi } from '@/api/auth';
import { request } from '@/api/client';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
const ask = request as unknown as (route: string, options?: object) => Promise<any>;
const say = (...a: unknown[]) => void fetch('http://localhost:3612/say', { method: 'POST', body: a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ') }).catch(() => undefined);
const d = new Date();
const TODAY = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const until = async (ok: () => boolean) => { for (let i = 0; i < 150 && !ok(); i++) await new Promise((r) => setTimeout(r, 200)); };
const EMAIL = 'lab@example.org', PASSWORD = 'Correct-horse-9';
const WHAT: Record<string, (more: string) => Promise<void>> = {
  async up() {
    await until(() => useAuthStore.getState().status !== 'booting');
    await authApi.register(EMAIL, PASSWORD);
  },
  async code(code) {
    await authApi.verifyEmail(EMAIL, code);
    await useAuthStore.getState().startSession(await authApi.login(EMAIL, PASSWORD));
    await until(() => keep.state.getState().standing === 'open');
    await ask('POST /users/onboarding', { body: { displayName: 'Qzname', age: 35, city: 'Pune', country: 'India', latitude: 18.5273, longitude: 73.8561 } });
    await ask('PUT /prayer-times/config', { body: { calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: 'HANAFI' } });
    await ask('POST /routine/items', { body: { kind: 'CUSTOM', name: 'qzhabit', startDate: TODAY, unit: 'TIMES', target: 1, days: [0, 1, 2, 3, 4, 5, 6] } });
    await keep.send();
  },
  async has() {
    await until(() => useAuthStore.getState().status !== 'booting' && keep.state.getState().standing === 'open');
    const { status, user } = useAuthStore.getState();
    const { standing, waiting, codeMark } = keep.state.getState();
    if (standing !== 'open') return say('HAS', { status, standing });
    const [prayers, items] = [await ask('GET /tracking/prayers/daily', { query: { limit: 100 } }), await ask('GET /routine/items')];
    say('HAS', { status, standing, waiting, codeMark, email: user?.email, prayers: prayers.items.length, items: items.map((i: { name: string }) => i.name) });
  },
};
const take = (url: string | null) => {
  const [, what, more = ''] = /[?&]lab=([a-z]+)(\d*)/.exec(url ?? '') ?? [];
  if (!what) return;
  WHAT[what]!(more).then(() => say('DONE', what), (e: unknown) => say('FAILED', what, String(e), (e as { code?: string })?.code ?? '', (e as Error)?.stack?.slice(0, 600) ?? ''));
};
void Linking.getInitialURL().then(take);
Linking.addEventListener('url', ({ url }) => take(url));
