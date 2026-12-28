import '../__testutils__/mocks';
import { tapEverything } from '../__testutils__/tap';

/** Settings, the screens under it, and a Rhythm report: every press (tap.tsx). */
tapEverything([
  { url: '/settings', title: 'Settings' },
  { url: '/account', title: 'Sign-in and security' },
  { url: '/prayer-times', title: 'Prayer times' },
  { url: '/settings/lists', title: 'Choices when you log' },
  { url: '/settings/lists/dhikr-types', title: 'Dhikr' },
  { url: '/settings/profile', title: 'Where you live' },
  { url: '/settings/reminders', title: 'Reminders' },
  { url: '/settings/privacy', title: 'Your privacy' },
  { url: '/way-back', title: 'The way back is always open' },
  { url: '/settings/connection', title: 'Connection' },
  { url: '/account/devices', title: 'Signed-in devices' },
  { url: '/rhythm/prayer', title: 'Each prayer' },
]);
