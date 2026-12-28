import { shortcut } from '../../modules/pause/iphone';

/**
 * With the pause on, an iPhone starts this app in the background each time the
 * other app opens, and brings it to the front to ask (modules/pause/ios/Shortcut).
 * Anything sent then would show the server when someone opens Instagram. So a
 * request waits until they are really in Muhasabah, which looks like any other
 * visit. Everywhere else, and with the pause off, nothing waits.
 */
let waiting: (() => void)[] = [];
/** An answer on a reminder is sent from the background, because they gave it (features/reminders/background.ts). */
let answering = 0;

const release = () => {
  const all = waiting;
  waiting = [];
  for (const go of all) go();
};
shortcut?.addListener('onSeen', release);

export function untilSeen(): Promise<void> | undefined {
  if (!shortcut || answering || !shortcut.isQuiet()) return undefined;
  return new Promise<void>((go) => void waiting.push(go)).then(untilSeen);
}

/** While this runs, requests leave as usual. */
export async function mayBeSent<T>(work: () => Promise<T>): Promise<T> {
  answering += 1;
  release();
  try {
    return await work();
  } finally {
    answering -= 1;
  }
}
