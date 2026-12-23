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
    await (require('./send') as typeof import('./send')).sendAnswers();
  } catch (error) {
    // The answer is still with the phone, and is taken the next time the app runs
    if (__DEV__) console.warn('[reminders] could not send yet', error);
  }
};

if (native && Platform.OS === 'android') AppRegistry.registerHeadlessTask('MuhasabahReminders', () => run);

if (native && Platform.OS === 'ios') {
  const answered = () => void run().finally(() => native?.finished?.());
  native.addListener('onAnswer', answered);
  // Started by the answer itself: it was given before this could listen. With the app on screen, ReminderSync takes it
  if (AppState.currentState !== 'active') {
    native.takeTaps().then((taps) => (taps === '[]' ? undefined : answered()), () => undefined);
  }
}
