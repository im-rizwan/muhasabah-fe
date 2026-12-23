import { AppState, Platform } from 'react-native';
import { deviceKey } from './device-key';

/**
 * False only between a restart of an iPhone and its first unlock. An answer
 * on a reminder can start the app in that gap, while the Keychain and every
 * locked file are closed. An app started then would find nobody signed in and
 * an empty queue, and go on believing it. The answer itself is safe: it stays
 * with the reminders (modules/reminders) until the app takes it.
 *
 * Android starts nothing of ours in that gap.
 */
export function phoneUnlocked(): boolean {
  if (Platform.OS !== 'ios' || AppState.currentState === 'active') return true;
  try {
    deviceKey();
    return true;
  } catch {
    return false;
  }
}

/** Starts the app over as soon as somebody opens it, which takes an unlock. */
export function startWhenOpened(startOver: () => void): void {
  const listening = AppState.addEventListener('change', (state) => {
    if (state !== 'active') return;
    listening.remove();
    startOver();
  });
}
