// Answers given on a reminder can start the app without its screens: this has to be known first
import { answerFirst } from '@/features/reminders/background';

/* eslint-disable @typescript-eslint/no-require-imports -- the screens are read only when it's their turn */
if (answerFirst) {
  (require('@/features/reminders/AnswerFirst') as typeof import('@/features/reminders/AnswerFirst')).registerAfter(answerFirst, () => {
    // Everything a normal start sets up, then the same app
    require('expo-router/entry');
    return (require('expo-router/build/qualified-entry') as typeof import('expo-router/build/qualified-entry')).App;
  });
} else {
  require('expo-router/entry');
}
