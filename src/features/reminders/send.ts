import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { takeAnswers } from './answers';
import { memory } from './memory';
import { schedule } from './schedule';
import { readSettings } from './settings';

/** Well inside the time either phone gives (40 s on Android, about 20 s on iPhone). */
const SEND_FOR_MS = 15_000;

const within = (work: Promise<unknown>, ms: number) => {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([work, new Promise((resolve) => (timer = setTimeout(resolve, ms)))]).finally(() => clearTimeout(timer));
};

/** Signed in or not, once that is known. The app's own launch may be asking at the same moment, and the later asking wins. */
async function session() {
  if (useAuthStore.getState().status === 'booting') await useAuthStore.getState().boot();
  if (useAuthStore.getState().status === 'booting') {
    let stop = () => {};
    const known = new Promise<void>((resolve) => (stop = useAuthStore.subscribe((s) => s.status !== 'booting' && resolve())));
    await within(known, SEND_FOR_MS);
    stop();
  }
  return useAuthStore.getState();
}

/**
 * After an answer on a reminder, with the app closed: saves it to the app's
 * queue, plans the coming days again, and sends what it can. Nothing depends
 * on it finishing. What isn't sent now goes when the app next runs.
 */
export async function sendAnswers(): Promise<void> {
  const { status, user } = await session();
  if (status !== 'signedIn' || !user) return;
  // Every kind of write has to be known before the queue sends any
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@/sync/definitions');
  await takeAnswers(user.id);
  const basis = memory.basis(user.id);
  const settings = readSettings(user.id);
  if (basis && settings.on) await schedule(user, settings, basis);
  outbox.attach(user.id);
  // First into this phone's own records, then on, locked
  await within(outbox.flush().then(() => keep.send()), SEND_FOR_MS);
}
