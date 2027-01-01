import type { Href } from 'expo-router';
import type { IconName } from '@/components/ui/Icon';
import { AHEAD_HREF } from '@/features/ahead/routes';
import { GROWTH_SECTIONS } from '@/features/growth/sections';
import { ADD_DEVICE_HREF, RECOVERY_HREF } from '@/features/key/home';
import { CONNECTION_HREF, EDIT_PROFILE_HREF, PAUSE_HREF, REMINDERS_HREF, SETTINGS_HREF } from '@/features/navigation';
import { FEATURE } from '@/features/pause/words';
import { QIBLA_HREF } from '@/features/qibla/routes';
import { BOOKMARKS_HREF, CHOOSE_HREF, QURAN_HOME, SEARCH_HREF } from '@/features/quran/routes';
import { EXCUSED_HREF, GOALS_HREF, ROUTINE_HREF } from '@/features/routine/routes';
import { LOG_ROUTES, PRAYER_TIMES_HREF } from '@/features/today/routes';

/**
 * Every place in the app someone may be looking for, with the words they may
 * use for it. Quick's sheet and Find are drawn from this one list, so a new
 * feature is found by adding one line here. A test (places.test.ts) fails when
 * a page of the app is neither here nor left out on purpose.
 *
 * Growth's sections come by themselves from GROWTH_SECTIONS.
 */
export interface Place {
  id: string;
  title: string;
  icon: IconName;
  href: Href;
  /** What it is for, in a few words. */
  line?: string;
  /** Other words for it, also the ones people use without knowing ours. In lower case. */
  words: string;
  /** Left out for someone it isn't for. */
  when?: (who: Who) => boolean;
}

/** What decides whether a place is shown. */
export interface Who {
  /** Excused days are for women, for someone who hasn't said, and for someone who has some already. */
  excused: boolean;
  /** Their entries are locked with a code of their own. */
  code: boolean;
  /** This device has their key, so it can let another one in: a phone. */
  key: boolean;
  /** This phone has screen time, or this is the website, whose page says what the phones have. An iPhone before iOS 26 has nothing. */
  pause: boolean;
}

export interface PlaceGroup {
  id: 'now' | 'log' | 'growth' | 'worship' | 'plan' | 'back' | 'change' | 'account';
  title: string;
  places: Place[];
}

/** Under Quick these four and the log tiles are large. Four, so a press never needs a scroll. */
const NOW: Place[] = [
  { id: 'qibla', title: 'Qibla', icon: 'salah', href: QIBLA_HREF, line: 'Which way to face', words: 'kaaba kaba kibla qiblah makkah mecca direction compass pray face prayer' },
  { id: 'read', title: 'Quran', icon: 'quran', href: '/quran/read', line: 'Read on from where you stopped', words: 'koran read recite mushaf verse ayah page book' },
  { id: 'dhikr', title: 'Dhikr', icon: 'dhikr', href: LOG_ROUTES.dhikr, line: 'Count as you go', words: 'zikr count counter tasbih tasbeeh beads subhanallah istighfar adhkar remembrance' },
  { id: 'times', title: 'Times', icon: 'clock', href: PRAYER_TIMES_HREF, line: 'Prayer times, and how they’re worked out', words: 'prayer salah namaz adhan azan fajr sunrise dhuhr zuhr asr maghrib isha schedule' },
];

const LOG: Place[] = [
  { id: 'log-prayer', title: 'Prayer', icon: 'check', href: '/worship?section=salah', line: 'Today or an earlier day', words: 'salah salat namaz prayed missed qada made up late yesterday past day' },
  { id: 'log-fast', title: 'Fast', icon: 'fasting', href: LOG_ROUTES.fasting, words: 'fasting sawm roza ramadan log' },
  { id: 'log-giving', title: 'Giving', icon: 'charity', href: LOG_ROUTES.charity, words: 'charity sadaqah zakat donation give kindness log' },
  { id: 'log-task', title: 'Task', icon: 'tasks', href: LOG_ROUTES.task, words: 'add to do todo errand shopping groceries' },
  { id: 'log-study', title: 'Study', icon: 'learn', href: LOG_ROUTES.study, words: 'learn lecture lesson book class hadith fiqh seerah log' },
  { id: 'log-move', title: 'Move', icon: 'fitness', href: LOG_ROUTES.fitness, words: 'exercise walk walking run gym workout sport movement fitness log' },
  { id: 'log-sleep', title: 'Sleep', icon: 'sleep', href: LOG_ROUTES.sleep, words: 'bed bedtime night nap woke tired log' },
  { id: 'log-food', title: 'Food', icon: 'health', href: LOG_ROUTES.food, words: 'eat ate meal water dates drink log' },
  { id: 'log-other-prayer', title: 'Witr, Duha', icon: 'moon', href: LOG_ROUTES.otherPrayer, line: 'And other prayers', words: 'another prayer sunnah nafl tahajjud taraweeh night log' },
  { id: 'log-quran', title: 'Reading', icon: 'edit', href: LOG_ROUTES.quran, line: 'What you read elsewhere', words: 'quran log by hand memorised listened revised mushaf' },
  { id: 'log-fitrah', title: 'Fitrah', icon: 'intention', href: LOG_ROUTES.fitrah, words: 'nails miswak hair ghusl hygiene log' },
];
/** Shown before "More" is pressed; that makes eight tiles with it. */
export const LOG_FIRST = 7;

/** Words for the sections of Growth. One without any is still found by its name. */
const GROWTH_WORDS: Record<string, { icon: IconName; line?: string; words: string }> = {
  study: { icon: 'learn', line: 'What you learned, and when', words: 'learning lectures books history' },
  skills: { icon: 'edit', line: 'Skills you’re working on', words: 'skill arabic practise practice hobby learn' },
  health: { icon: 'health', line: 'Sleep, movement, food and fitrah', words: 'body weight medicine medication sleep walk food fitness' },
  lists: { icon: 'tasks', line: 'Anything of your own to keep track of', words: 'list custom own track tracker medicine medication tablet vitamin water weight blood pressure measure measurement' },
};
export const growthPlaces = (sections: readonly { id: string; label: string }[] = GROWTH_SECTIONS): Place[] =>
  sections.map(({ id, label }) => ({ ...(GROWTH_WORDS[id] ?? { icon: 'intention', words: '' }), id: `growth-${id}`, title: label, href: `/growth?section=${id}` as Href }));

const WORSHIP: Place[] = [
  { id: 'quran-home', title: 'Your Quran reading', icon: 'quran', href: QURAN_HOME, line: 'What you read so far', words: 'quran history log verses surahs' },
  { id: 'surahs', title: 'Choose a surah', icon: 'quran', href: CHOOSE_HREF, words: 'quran surah juz page list kahf yasin mulk' },
  { id: 'quran-search', title: 'Search the Quran', icon: 'search', href: SEARCH_HREF, words: 'verse words find ayah' },
  { id: 'bookmarks', title: 'Bookmarks and notes', icon: 'bookmark', href: BOOKMARKS_HREF, words: 'quran saved verse favourite favorite note' },
  { id: 'fasts', title: 'Your fasts', icon: 'fasting', href: '/worship?section=fasting', words: 'fasting history ramadan' },
  { id: 'giving', title: 'Your giving', icon: 'charity', href: '/worship?section=giving', words: 'charity sadaqah zakat history' },
];

const PLAN: Place[] = [
  { id: 'routine', title: 'Your routine', icon: 'tasks', href: ROUTINE_HREF, line: 'Add, change or pause a habit, or make another routine', words: 'habit habits daily extra other another optional temporary travel ramadan tahajjud skin care exams' },
  { id: 'goals', title: 'Goals', icon: 'check', href: GOALS_HREF, words: 'goal target milestone' },
  { id: 'tasks', title: 'All your tasks', icon: 'tasks', href: '/plan/tasks', words: 'to do todo list days' },
  { id: 'intentions', title: 'Your intentions', icon: 'intention', href: '/plan/intentions', words: 'intention niyyah hold' },
  { id: 'excused', title: 'Excused days', icon: 'sleep', href: EXCUSED_HREF, words: 'period menstruation haid hayd nifas pregnant pause prayers ill sick', when: (who) => who.excused },
];

const BACK: Place[] = [
  { id: 'rhythm', title: 'Rhythm', icon: 'rhythm', href: '/rhythm', line: 'Weeks, months and years, and any past day', words: 'report chart graph numbers statistics stats progress history calendar yesterday past day' },
  { id: 'ahead', title: 'If you lived 63 years', icon: 'clock', href: AHEAD_HREF, line: 'Your life in years, months, weeks or days', words: 'the time ahead life left death age born birthday boxes' },
];

const CHANGE: Place[] = [
  { id: 'place', title: 'Your place, when you travel', icon: 'location', href: EDIT_PROFILE_HREF, line: 'The city your times are for', words: 'city location country travel travelling traveling trip moved move house address profile name age' },
  { id: 'reminders', title: 'Reminders', icon: 'bell', href: REMINDERS_HREF, words: 'notifications notification alarm alert nudge remind adhan quiet sound' },
  { id: 'pause', title: FEATURE, icon: 'phone', href: PAUSE_HREF, words: 'pause before apps phone use usage how long limit block blocker instagram youtube tiktok whatsapp distraction focus scroll scrolling social media addiction', when: (who) => who.pause },
  { id: 'method', title: 'How times are calculated', icon: 'clock', href: '/prayer-times/method', words: 'prayer times method angle karachi isna wrong masjid mosque' },
  { id: 'asr', title: 'Asr, Hanafi or standard', icon: 'salah', href: '/prayer-times/asr', words: 'hanafi shafi school madhab prayer time later' },
  { id: 'adjust', title: 'Adjust prayer times', icon: 'clock', href: '/prayer-times/adjust', words: 'minutes earlier later wrong correct' },
  { id: 'lists', title: 'Choices when you log', icon: 'tasks', href: '/settings/lists', line: 'Places you pray, dhikr, food and more', words: 'your lists custom add own names items choices' },
  { id: 'settings', title: 'All settings', icon: 'settings', href: SETTINGS_HREF, words: 'preferences options profile' },
];

const ACCOUNT: Place[] = [
  { id: 'account', title: 'Account', icon: 'mail', href: '/account', line: 'Email, password, devices, signing out', words: 'sign out log out logout email security' },
  { id: 'password', title: 'Change password', icon: 'lock', href: '/account/password', words: 'security forgot' },
  { id: 'devices', title: 'Signed-in devices', icon: 'phone', href: '/account/devices', words: 'phone lost stolen session' },
  { id: 'add-device', title: 'Add a device', icon: 'laptop', href: ADD_DEVICE_HREF, line: 'Scan a browser or your other phone', words: 'qr scan code computer laptop web browser new phone tablet link sign in', when: (who) => who.key },
  { id: 'recovery', title: 'Recovery code', icon: 'lock', href: RECOVERY_HREF, words: 'key backup new phone encryption', when: (who) => who.code },
  { id: 'privacy', title: 'Your privacy', icon: 'lock', href: '/settings/privacy', line: 'Who can read what you log', words: 'private locked encryption secret see read data safe' },
  { id: 'connection', title: 'Connection', icon: 'globe', href: CONNECTION_HREF, words: 'sync offline internet saved server' },
  { id: 'delete', title: 'Delete your account', icon: 'close', href: '/account/delete', words: 'remove erase leave' },
];

export const GROUPS: PlaceGroup[] = [
  { id: 'now', title: 'Right now', places: NOW },
  { id: 'log', title: 'Log', places: LOG },
  { id: 'growth', title: 'Growth', places: growthPlaces() },
  { id: 'worship', title: 'Worship', places: WORSHIP },
  { id: 'plan', title: 'Plan', places: PLAN },
  { id: 'back', title: 'Look back', places: BACK },
  { id: 'change', title: 'Change something', places: CHANGE },
  { id: 'account', title: 'Account', places: ACCOUNT },
];

export const groupsFor = (who: Who): PlaceGroup[] => GROUPS.map((g) => ({ ...g, places: g.places.filter((p) => !p.when || p.when(who)) }));
