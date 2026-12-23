import { reloadAppAsync } from 'expo';
import { AppRegistry } from 'react-native';
import { phoneUnlocked, startWhenOpened } from '@/services/unlocked';

/* eslint-disable @typescript-eslint/no-require-imports */
if (phoneUnlocked()) {
  // Answers given on a reminder can start the app without its screens: this has to be known first
  require('@/features/reminders/background');
  require('@/lab/web');
  require('expo-router/entry');
} else {
  // Nothing can be read yet, so nothing of the app runs yet
  AppRegistry.registerComponent('main', () => () => null);
  startWhenOpened(() => void reloadAppAsync('The phone is unlocked'));
}
