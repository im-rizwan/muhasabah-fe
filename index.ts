import '@/lab/clock';
import { reloadAppAsync } from 'expo';
import { AppRegistry } from 'react-native';
import { phoneUnlocked, startWhenOpened } from '@/services/unlocked';

/* eslint-disable @typescript-eslint/no-require-imports -- each part is read only when it's its turn */
if (phoneUnlocked()) {
  // Answers given on a reminder can start the app without its screens: this has to be known first
  const { answerFirst } = require('@/features/reminders/background') as typeof import('@/features/reminders/background');
  require('@/lab/web');
  if (answerFirst) {
    (require('@/features/reminders/AnswerFirst') as typeof import('@/features/reminders/AnswerFirst')).registerAfter(answerFirst, () => {
      // Everything a normal start sets up, then the same app
      require('expo-router/entry');
      return (require('expo-router/build/qualified-entry') as typeof import('expo-router/build/qualified-entry')).App;
    });
  } else {
    require('expo-router/entry');
  }
} else {
  // Nothing can be read yet, so nothing of the app runs yet
  AppRegistry.registerComponent('main', () => () => null);
  startWhenOpened(() => void reloadAppAsync('The phone is unlocked'));
}
