import fs from 'fs';
import path from 'path';
import { SMOKE_IDS } from './server';

/**
 * The route inventory: every route file under src/app, how the smoke suite
 * opens it and what it must show. The static test fails when a route file is
 * added without a line here, so every new screen joins the walk.
 *
 * - access: who may open it. public: anyone (the walk opens it signed out);
 *   signedIn: behind src/app/(app)/_layout.tsx; onboarding: behind
 *   src/app/onboarding/_layout.tsx; start: the Opening screen; dev: the gallery.
 * - title: words the screen shows once open, whatever the server did.
 * - titles: per state, where the words depend on what the server answered.
 * - lands: where the router ends up, when the url redirects (default: the url's path).
 * - waitsForData: the screen draws nothing of its own until its first load
 *   answers, so while the server wakes it shows "Waking things up" only.
 */
export type Access = 'public' | 'signedIn' | 'onboarding' | 'start' | 'dev';
export type State = 'typical' | 'empty' | 'error' | 'offline' | 'waking' | 'signedOut';

export interface SmokeRoute {
  file: string;
  url: string;
  access: Access;
  title: string | RegExp;
  titles?: Partial<Record<State, string | RegExp>>;
  lands?: string;
  /** On the web, where it differs (reminders only come from the phone app). */
  web?: { lands: string; title: string };
  waitsForData?: boolean;
}

export const ROUTES: SmokeRoute[] = [
  { file: './index.tsx', url: '/', access: 'start', title: 'Good afternoon, Aisha', lands: '/today', waitsForData: true },
  { file: './welcome.tsx', url: '/welcome', access: 'public', title: 'A quiet place to return to yourself' },
  { file: './sign-in.tsx', url: '/sign-in', access: 'public', title: 'Welcome back' },
  { file: './with-your-phone.tsx', url: '/with-your-phone', access: 'public', title: 'Sign in with your other phone', web: { lands: '/with-your-phone', title: 'Sign in with your phone' } },
  { file: './register.tsx', url: '/register', access: 'public', title: 'How old are you?', web: { lands: '/register', title: 'Start on your phone' } },
  { file: './forgot.tsx', url: '/forgot', access: 'public', title: 'Reset your password' },
  { file: './verify.tsx', url: '/verify', access: 'public', title: 'Check your email', web: { lands: '/register', title: 'Start on your phone' } },
  { file: './reset-code.tsx', url: '/reset-code', access: 'public', title: 'Enter your code' },
  // Opened without a confirmed code (none in this state), it sends the person back to ask for one
  { file: './reset-password.tsx', url: '/reset-password', access: 'public', title: 'Reset your password', lands: '/forgot' },
  { file: './reset-done.tsx', url: '/reset-done', access: 'public', title: 'Password changed' },
  // For a device that doesn't have the key: here it goes on to Today
  { file: './unlock.tsx', url: '/unlock', access: 'signedIn', title: 'Good afternoon, Aisha', lands: '/today', waitsForData: true },
  // Without an account: the Qibla, the Quran, and the way in from the app's icon
  { file: './open/qibla.tsx', url: '/open/qibla', access: 'public', title: 'Qibla' },
  { file: './open/quran.tsx', url: '/open/quran', access: 'public', title: 'Your own place, bookmarks and notes are here once you sign in.' },
  { file: './open/read.tsx', url: '/open/read', access: 'public', title: 'Al-Fatihah' },
  { file: './open/search.tsx', url: '/open/search', access: 'public', title: 'Search' },
  { file: './open/[place].tsx', url: '/open/prayer', access: 'start', title: 'Good afternoon, Aisha', lands: '/today', waitsForData: true },
  { file: './goodbye.tsx', url: '/goodbye', access: 'public', title: 'Your account has been deleted' },
  { file: './+not-found.tsx', url: '/no-such-page', access: 'public', title: 'This page isn’t here' },

  { file: './onboarding/verified.tsx', url: '/onboarding/verified', access: 'onboarding', title: 'Email confirmed' },
  // Only for someone whose device has just made their key: the walk's server answers everything itself
  { file: './onboarding/about.tsx', url: '/onboarding/about', access: 'onboarding', title: 'A little about you' },
  { file: './onboarding/where.tsx', url: '/onboarding/where', access: 'onboarding', title: 'Where are you based?' },
  { file: './onboarding/prayer.tsx', url: '/onboarding/prayer', access: 'onboarding', title: 'How should we set your prayer times?' },
  { file: './onboarding/reminders.tsx', url: '/onboarding/reminders', access: 'onboarding', title: 'Log without opening the app', web: { lands: '/onboarding/ahead', title: 'If you lived 63 years' } },
  { file: './onboarding/ahead.tsx', url: '/onboarding/ahead', access: 'onboarding', title: 'If you lived 63 years' },
  { file: './onboarding/start.tsx', url: '/onboarding/start', access: 'onboarding', title: 'What would you like to begin with?' },

  { file: './(app)/(tabs)/today/index.tsx', url: '/today', access: 'signedIn', title: 'Good afternoon, Aisha', waitsForData: true },
  { file: './(app)/(tabs)/plan/index.tsx', url: '/plan', access: 'signedIn', title: 'Plan' },
  { file: './(app)/(tabs)/worship/index.tsx', url: '/worship', access: 'signedIn', title: 'Worship' },
  { file: './(app)/(tabs)/rhythm/index.tsx', url: '/rhythm', access: 'signedIn', title: 'Rhythm' },
  { file: './(app)/account/index.tsx', url: '/account', access: 'signedIn', title: 'Sign-in and security' },
  { file: './(app)/account/devices.tsx', url: '/account/devices', access: 'signedIn', title: 'Signed-in devices' },
  { file: './(app)/account/add-device.tsx', url: '/account/add-device', access: 'signedIn', title: 'Add a device' },
  { file: './(app)/account/email.tsx', url: '/account/email', access: 'signedIn', title: 'Change email' },
  // Needs the new address from Change email: opened on its own, it goes back there
  { file: './(app)/account/email-code.tsx', url: '/account/email-code', access: 'signedIn', title: 'Change email', lands: '/account/email' },
  { file: './(app)/account/password.tsx', url: '/account/password', access: 'signedIn', title: 'Change password' },
  { file: './(app)/account/delete/index.tsx', url: '/account/delete', access: 'signedIn', title: 'Before you go' },
  { file: './(app)/account/delete/confirm.tsx', url: '/account/delete/confirm', access: 'signedIn', title: 'Confirm it’s you' },
  { file: './(app)/account/delete/code.tsx', url: '/account/delete/code', access: 'signedIn', title: 'Last check' },
  // Growth has no tab: Quick, Find and Today's tiles open it over the tabs
  { file: './(app)/growth/index.tsx', url: '/growth', access: 'signedIn', title: 'Growth' },
  { file: './(app)/find.tsx', url: '/find', access: 'signedIn', title: 'Find' },
  // Only there because Apple's tab bar wants a route behind every item
  { file: './(app)/(tabs)/quick.tsx', url: '/quick', access: 'signedIn', title: 'Find', lands: '/find' },
  // Where these two lived before Plan had a tab of its own
  { file: './(app)/growth/intentions.tsx', url: '/growth/intentions', access: 'signedIn', title: 'Your intentions', lands: '/plan/intentions' },
  { file: './(app)/growth/tasks.tsx', url: '/growth/tasks', access: 'signedIn', title: 'Tasks', lands: '/plan/tasks' },
  { file: './(app)/plan/intentions.tsx', url: '/plan/intentions', access: 'signedIn', title: 'Your intentions' },
  { file: './(app)/plan/version/[id].tsx', url: `/plan/version/${SMOKE_IDS.version}`, access: 'signedIn', title: 'Travel', waitsForData: true, titles: { empty: 'It isn’t here', error: 'Couldn’t load this routine', offline: 'Couldn’t load this routine' } },
  { file: './(app)/plan/excused.tsx', url: '/plan/excused', access: 'signedIn', title: 'Excused days' },
  { file: './(app)/plan/start.tsx', url: '/plan/start', access: 'signedIn', title: 'Start small' },
  { file: './(app)/plan/tasks.tsx', url: '/plan/tasks', access: 'signedIn', title: 'Tasks' },
  {
    file: './(app)/growth/skill/[id].tsx',
    url: `/growth/skill/${SMOKE_IDS.skill}`,
    access: 'signedIn',
    title: 'Arabic grammar',
    waitsForData: true,
    titles: { empty: 'This skill isn’t here any more', error: 'Couldn’t load this skill', offline: 'Couldn’t load this skill' },
  },
  { file: './(app)/prayer-times/index.tsx', url: '/prayer-times', access: 'signedIn', title: 'Prayer times' },
  { file: './(app)/prayer-times/adjust.tsx', url: '/prayer-times/adjust', access: 'signedIn', title: 'Adjust each prayer' },
  { file: './(app)/prayer-times/asr.tsx', url: '/prayer-times/asr', access: 'signedIn', title: 'Asr' },
  { file: './(app)/prayer-times/method.tsx', url: '/prayer-times/method', access: 'signedIn', title: 'Calculation method' },
  { file: './(app)/qibla.tsx', url: '/qibla', access: 'signedIn', title: 'Qibla' },
  { file: './(app)/quran/read.tsx', url: '/quran/read#67:13', access: 'signedIn', title: 'Al-Mulk' },
  { file: './(app)/quran/bookmarks.tsx', url: '/quran/bookmarks', access: 'signedIn', title: 'Bookmarks' },
  { file: './(app)/quran/choose.tsx', url: '/quran/choose', access: 'signedIn', title: 'Quran' },
  { file: './(app)/quran/search.tsx', url: '/quran/search#refuge', access: 'signedIn', title: 'Search' },
  { file: './(app)/quran/surah.tsx', url: '/quran/surah', access: 'signedIn', title: 'Choose a surah' },
  { file: './(app)/rhythm/day/[day].tsx', url: '/rhythm/day/2026-12-10', access: 'signedIn', title: 'Thursday 10 December' },
  { file: './(app)/rhythm/ahead.tsx', url: '/rhythm/ahead', access: 'signedIn', title: 'If you lived 63 years' },
  { file: './(app)/rhythm/[report].tsx', url: '/rhythm/prayer', access: 'signedIn', title: 'Each prayer', titles: { empty: 'Nothing logged on these dates', error: 'Prayer', offline: 'Prayer', waking: 'Prayer' } },
  { file: './(app)/settings/index.tsx', url: '/settings', access: 'signedIn', title: 'Settings' },
  { file: './(app)/settings/connection.tsx', url: '/settings/connection', access: 'signedIn', title: 'Connection' },
  { file: './(app)/settings/privacy.tsx', url: '/settings/privacy', access: 'signedIn', title: 'Your privacy' },
  { file: './(app)/settings/recovery.tsx', url: '/settings/recovery', access: 'signedIn', title: 'Recovery code' },
  { file: './(app)/settings/profile.tsx', url: '/settings/profile', access: 'signedIn', title: 'Where you live' },
  { file: './(app)/settings/reminders.tsx', url: '/settings/reminders', access: 'signedIn', title: 'Reminders' },
  // Only an Android phone can; everywhere else it says so
  { file: './(app)/settings/pause.tsx', url: '/settings/pause', access: 'signedIn', title: 'Screen time' },
  { file: './(app)/settings/pause-apps.tsx', url: '/settings/pause-apps', access: 'signedIn', title: 'All apps' },
  { file: './(app)/settings/pause-question.tsx', url: '/settings/pause-question', access: 'signedIn', title: 'The question page' },
  { file: './(app)/settings/pause-steps.tsx', url: '/settings/pause-steps', access: 'signedIn', title: 'Set up an app' },
  { file: './(app)/settings/lists/index.tsx', url: '/settings/lists', access: 'signedIn', title: 'Choices when you log' },
  { file: './(app)/settings/lists/[list].tsx', url: '/settings/lists/dhikr-types', access: 'signedIn', title: 'Dhikr' },
  { file: './(app)/way-back.tsx', url: '/way-back', access: 'signedIn', title: 'The way back is always open' },

  { file: './dev/components.tsx', url: '/dev/components', access: 'dev', title: 'Sign-in and security' },
];

const APP_DIR = path.resolve(__dirname, '../../app');

/** Every route file's path pattern, e.g. "/growth/skill/[id]" for ./(app)/growth/skill/[id].tsx. */
export function patternOf(file: string): string {
  const parts = file
    .replace(/^\.\//, '')
    .replace(/\.tsx?$/, '')
    .split('/')
    .filter((p) => !/^\(.*\)$/.test(p) && p !== 'index');
  return `/${parts.join('/')}`;
}

/** The route file a path opens, or null (a dead link). Static segments win over dynamic ones. */
export function resolvePath(files: string[], pathname: string): { file: string; params: Record<string, string> } | null {
  const target = pathname.split('/').filter(Boolean);
  let best: { file: string; params: Record<string, string>; dynamic: number } | null = null;
  for (const file of files) {
    if (file.includes('+not-found') || /\/_layout\.tsx$/.test(file)) continue;
    const segments = patternOf(file).split('/').filter(Boolean);
    if (segments.length !== target.length) continue;
    const params: Record<string, string> = {};
    let dynamic = 0;
    const ok = segments.every((seg, i) => {
      const m = /^\[(.+)\]$/.exec(seg);
      if (m) {
        params[m[1]] = decodeURIComponent(target[i]);
        dynamic += 1;
        return target[i].length > 0;
      }
      return seg === target[i];
    });
    if (ok && (!best || dynamic < best.dynamic)) best = { file, params, dynamic };
  }
  return best ? { file: best.file, params: best.params } : null;
}

/** The search params a route file reads (`useLocalSearchParams<{ … }>`), dynamic segments included. */
export function paramsRead(file: string): Set<string> {
  const source = fs.readFileSync(path.join(APP_DIR, file), 'utf8');
  const keys = new Set<string>();
  for (const m of source.matchAll(/useLocalSearchParams<\{([^}]*)\}>/g)) {
    for (const k of m[1].matchAll(/(\w+|#)'?\??\s*:/g)) keys.add(k[1]);
  }
  return keys;
}
