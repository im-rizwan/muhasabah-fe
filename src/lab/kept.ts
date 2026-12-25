/* Only on the branch lab-lock, which is never merged: the app as it really keeps things (the locked ledger, the outbox, its own keys), with a server at the end of the wire that knows locked boxes only. After the first start that server is out of reach for good. */
import { AxiosError, type AxiosAdapter } from 'axios';
import { getLinkingURL } from 'expo-linking';
import { router } from 'expo-router';
import { Platform, Settings } from 'react-native';
import { authApi } from '@/api/auth';
import { http, request } from '@/api/client';
import { trackingPrayersApi } from '@/api/tracking-prayers';
import { addDays, localDay } from '@/features/today/date';
import { keep } from '@/ledger/here';
import { welcomeFlag } from '@/services/flags';
import { createKeyValueStorage } from '@/services/kv-storage';
import { useAuthStore } from '@/store/auth';
import { FakeBackend } from '@/vault/__testutils__/backend';

const store = createKeyValueStorage('lab-kept');
// Marks on one clock, and every time the app's own thread stood still
const begunAt = Date.now();
(globalThis as any).lab = (what: string) => console.log(`[lab] ${String(Date.now() - begunAt).padStart(6)} ${what}`);
let beat = Date.now();
setInterval(() => {
  const now = Date.now();
  if (now - beat > 130) (globalThis as any).lab(`STOOD STILL ${now - beat - 25} ms`);
  beat = now;
}, 25);
export function labSay(line: string): void {
  if (Platform.OS === 'ios') Settings.set({ lab: `${Settings.get('lab') ?? ''}${line}\n` });
  else console.log(`[lab] ${line}`);
}

/** True when this start is one of these, so the fake data stays away. */
export function installKept(): boolean {
  const begun = store.getString('begun') === '1';
  const url = Platform.OS === 'ios' ? String(Settings.get('demo') ?? '') : (getLinkingURL() ?? '');
  if (!begun && !url.includes('data=kept')) return false;
  const backend = new FakeBackend('lab@example.com', 'Correct-horse-9');
  const slow = Number(/slow=(\d+)/.exec(url)?.[1] ?? 60);
  const year = url.includes('year=1');
  let begunHere = begun;
  const adapter: AxiosAdapter = async (config) => {
    if (String(config.url).includes('/health') && !backend.offline) return { status: 200, statusText: '', data: { success: true, data: { status: 'ok', database: 'connected' } }, headers: { 'content-type': 'application/json' }, config };
    await new Promise((r) => setTimeout(r, begunHere ? slow : 0));
    if (begun) throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    return backend.adapter(config);
  };
  http.defaults.adapter = adapter;
  void welcomeFlag.markSeen();
  if (!begun) setTimeout(() => void begin(year).then(() => ((begunHere = true), labSay('READY')), (e) => labSay(`NOT READY ${String((e as Error)?.stack ?? e).slice(0, 1400)}`)), 1500);
  const go = /go=([^&]+)/.exec(url)?.[1];
  if (go) {
    const timer = setInterval(() => {
      if (useAuthStore.getState().status !== 'signedIn' || !['open'].includes(keep.state.getState().standing)) return;
      clearInterval(timer);
      setTimeout(() => router.push(decodeURIComponent(go) as never), 1500);
    }, 300);
  }
  labSay(`kept, ${begun ? 'out of reach' : 'first start'}`);
  return true;
}

/** A year of someone who logs a lot: the five prayers, Quran, dhikr and a habit, most days. */
async function aYear(): Promise<void> {
  const statuses = await trackingPrayersApi.statuses();
  const on = statuses.find((x) => x.name === 'PRAYED_ON_TIME')!.id;
  const today = localDay();
  for (let d = 1; d < 360; d++) {
    const date = addDays(today, -d);
    for (const [i, prayerName] of (['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const).entries()) if ((d * 7 + i * 3) % 10) await request('POST /tracking/prayers/daily', { body: { date, prayerName, prayerStatusId: on } } as never);
    if (d % 3) await request('POST /tracking/quran', { body: { date, surahNumber: 18, surahName: 'Al-Kahf', versesCount: 10 } } as never).catch((e) => d === 1 && labSay(`quran ${String(e)}`));
  }
}

async function begin(year: boolean): Promise<void> {
  await useAuthStore.getState().startSession(await authApi.login('lab@example.com', 'Correct-horse-9'));
  // The start may still be asking the server from before the sign-in, and then asks again by itself
  for (let i = 0; i < 40 && keep.state.getState().standing === 'asking'; i++) await new Promise((r) => setTimeout(r, 250));
  const { standing, code } = keep.state.getState();
  // A phone makes its key by itself and is open at once; a browser takes the code back first
  if (standing === 'code' && code) {
    const begun = await keep.begin(code);
    if (!(begun as { ok: boolean }).ok) throw new Error(JSON.stringify(begun));
  } else if (standing !== 'open') throw new Error(`it stands at ${standing}, failed ${keep.state.getState().failed}, ${String((keep as unknown as { trouble: Error | null }).trouble?.stack ?? (keep as unknown as { trouble: unknown }).trouble).slice(0, 900)}, visit ${(keep as unknown as { visit: number }).visit}`);
  await request('POST /users/onboarding', { body: { displayName: 'qzname', age: 30, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 } } as never);
  await request('PUT /prayer-times/config', { body: { calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: 'HANAFI' } } as never);
  await request('POST /routine/items', { body: { kind: 'CUSTOM', name: 'qzhabit', startDate: localDay(), unit: 'TIMES', target: 1, days: [0, 1, 2, 3, 4, 5, 6], part: 'EVENING' } } as never);
  if (year) await aYear();
  await keep.send();
  const { waiting, failed } = keep.state.getState();
  if (waiting || failed) throw new Error(`waiting ${waiting}, failed ${failed}`);
  useAuthStore.setState({ user: keep.person() as never });
  store.set('begun', '1');
}
