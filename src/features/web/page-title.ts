/**
 * The browser tab's title for each page (page-title.web.ts and WebPageTitle).
 * Kept here, free of web code, so it can be tested anywhere.
 */
const APP = 'Muhasabah';

const EXACT: Record<string, string> = {
  '/welcome': 'Welcome',
  '/sign-in': 'Sign in',
  '/register': 'Create your account',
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
  '/rhythm/ahead': 'The time ahead',
  '/rhythm/ahead-days': 'Every day',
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
  '/settings/recovery': 'Recovery code',
  '/settings/reminders': 'Reminders',
  '/settings/connection': 'Connection',
  '/settings/lists': 'Your lists',
  '/account': 'Account',
  '/account/email': 'Change email',
  '/account/email-code': 'Change email',
  '/account/password': 'Change password',
  '/account/devices': 'Signed-in devices',
  '/way-back': 'The way back',
  '/prayer-times': 'Prayer times',
  '/prayer-times/method': 'Calculation method',
  '/prayer-times/asr': 'Asr',
  '/prayer-times/adjust': 'Adjust prayer times',
};

const PREFIX: [string, string][] = [
  ['/onboarding/', 'Getting started'],
  ['/account/delete', 'Delete account'],
  ['/settings/lists/', 'Your lists'],
  ['/plan/version/', 'A version of your routine'],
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
