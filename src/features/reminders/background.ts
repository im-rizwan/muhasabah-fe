import { AppRegistry, AppState, Platform } from 'react-native';
import { native } from '../../../modules/reminders';

/**
 * Loaded before the app itself (index.ts), because after an answer the phone
 * may start only this: Android as a task without a screen, iPhone by opening
 * the app in the background.
 */
const run = async () => {
  try {
    // Read only when it's needed: every normal start passes through this file
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { mayBeSent } = require('@/api/quiet') as typeof import('@/api/quiet');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    await mayBeSent(() => (require('./send') as typeof import('./send')).sendAnswers());
  } catch (error) {
    // The answer is still with the phone, and is taken the next time the app runs
    if (__DEV__) console.warn('[reminders] could not send yet', error);
  }
};

if (native && Platform.OS === 'android') AppRegistry.registerHeadlessTask('MuhasabahReminders', () => run);

/** On an iPhone that an answer started: settles once the answer is dealt with or someone opens the app. Otherwise null, and nothing waits. */
export let answerFirst: Promise<void> | null = null;

if (native && Platform.OS === 'ios') {
  let dealtWith = () => {};
  const answered = () =>
    void run().finally(() => {
      native?.finished?.();
      dealtWith();
    });
  native.addListener('onAnswer', answered);
  if (AppState.currentState === 'background') {
    answerFirst = new Promise((resolve) => {
      const opened = AppState.addEventListener('change', (state) => state !== 'background' && dealtWith());
      dealtWith = () => {
        opened.remove();
        resolve();
      };
    });
  }
  // Started by the answer itself: it was given before this could listen. With the app on screen, ReminderSync takes it
  if (AppState.currentState !== 'active') {
    native.takeTaps().then((taps) => (taps === '[]' ? undefined : answered()), () => undefined);
  }
}
