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

/**
 * After an answer on a reminder, with the app closed: saves it to the app's
 * queue, plans the coming days again, and sends what it can. Nothing depends
 * on it finishing. What isn't sent now goes when the app next runs.
 */
export async function sendAnswers(): Promise<void> {
  if (useAuthStore.getState().status === 'booting') await useAuthStore.getState().boot();
  const { status, user } = useAuthStore.getState();
  if (status !== 'signedIn' || !user) return;
  // Every kind of write has to be known before the queue sends any
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@/sync/definitions');
  await takeAnswers(user.id);
  const basis = memory.basis(user.id);
  const settings = readSettings(user.id);
  if (basis && settings.on) await schedule(user, settings, basis, null);
  outbox.attach(user.id);
  await within(outbox.flush(), SEND_FOR_MS);
}
