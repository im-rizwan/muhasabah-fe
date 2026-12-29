import { FEATURE } from '@/features/pause/words';

/**
 * The browser tab's title for each page (page-title.web.ts and WebPageTitle).
 * Kept here, free of web code, so it can be tested anywhere.
 */
const APP = 'Muhasabah';

const EXACT: Record<string, string> = {
  '/welcome': 'Welcome',
  '/sign-in': 'Sign in',
  '/register': 'Start on your phone',
  '/verify': 'Check your email',
  '/forgot': 'Reset your password',
  '/reset-code': 'Enter your code',
  '/reset-password': 'Choose a new password',
  '/reset-done': 'Password changed',
  '/goodbye': 'Account deleted',
  '/unlock': 'Open your entries',
  '/today': 'Today',
  '/worship': 'Worship',
  '/plan': 'Plan',
  '/growth': 'Growth',
  '/find': 'Find',
  '/quick': 'Find',
  '/open/qibla': 'Qibla',
  '/open/quran': 'Quran',
  '/open/read': 'Quran',
  '/open/search': 'Search the Quran',
  '/rhythm': 'Rhythm',
  '/rhythm/ahead': 'If you lived 63 years',
  '/qibla': 'Qibla',
  '/quran/read': 'Quran',
  '/quran/bookmarks': 'Bookmarks',
  '/quran/choose': 'Quran',
  '/quran/search': 'Search the Quran',
  '/quran/surah': 'Choose a surah',
  '/plan/tasks': 'Tasks',
  '/plan/intentions': 'Intentions',
  '/plan/start': 'Start a routine',
  '/plan/excused': 'Excused days',
  '/settings': 'Settings',
  '/settings/profile': 'Profile',
  '/settings/privacy': 'Your privacy',
  '/settings/recovery': 'Recovery code',
  '/settings/reminders': 'Reminders',
  '/settings/pause': FEATURE,
  '/settings/pause-apps': 'All apps',
  '/settings/pause-question': 'The question page',
  '/settings/pause-steps': 'Set up an app',
  '/settings/connection': 'Connection',
  '/settings/lists': 'Choices when you log',
  '/account': 'Account',
  '/account/email': 'Change email',
  '/account/email-code': 'Change email',
  '/account/password': 'Change password',
  '/account/devices': 'Signed-in devices',
  '/account/add-device': 'Add a device',
  '/with-your-phone': 'Sign in with your phone',
  '/way-back': 'The way back',
  '/prayer-times': 'Prayer times',
  '/prayer-times/method': 'Calculation method',
  '/prayer-times/asr': 'Asr',
  '/prayer-times/adjust': 'Adjust prayer times',
};

const PREFIX: [string, string][] = [
  ['/onboarding/', 'Getting started'],
  ['/account/delete', 'Delete account'],
  ['/settings/lists/', 'Choices when you log'],
  ['/plan/version/', 'Your routine, for a while'],
  ['/growth/skill/', 'Skill'],
  ['/rhythm/day/', 'A day'],
  ['/rhythm/', 'Rhythm report'],
];

/** "Prayer times · Muhasabah"; the app's name alone where a page has no name of its own. */
export function pageTitle(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/';
  const name = EXACT[path] ?? PREFIX.find(([p]) => path.startsWith(p))?.[1];
  return name ? `${name} · ${APP}` : APP;
}
