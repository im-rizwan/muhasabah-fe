import { ROUTES } from '@/smoke/__testutils__/routes';
import { GROUPS, groupsFor, growthPlaces, LOG_FIRST } from '../places';
import { findPlaces } from '../search';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const ALL = GROUPS.flatMap((g) => g.places);
const path = (href: unknown) => String(href).split(/[?#]/)[0]!;

/** Pages nobody looks for by name, each with where it is reached from. A new page goes here or into places.ts. */
const LEFT_OUT: Record<string, string> = {
  './(app)/(tabs)/today/index.tsx': 'the first page',
  './(app)/(tabs)/quick.tsx': 'leads to Find',
  './(app)/find.tsx': 'Find itself',
  './(app)/growth/skill/[id].tsx': 'one skill, from Skills',
  './(app)/growth/intentions.tsx': 'an old address',
  './(app)/growth/tasks.tsx': 'an old address',
  './(app)/plan/start.tsx': 'choosing a first routine, from Today and Plan',
  './(app)/plan/version/[id].tsx': 'one version, from the routine',
  './(app)/quran/surah.tsx': 'part of the form for a reading',
  './(app)/rhythm/[report].tsx': 'one report, from Rhythm',
  './(app)/rhythm/day/[day].tsx': 'one day, from Rhythm',
  './(app)/settings/lists/[list].tsx': 'one list, from Your lists',
  './(app)/settings/pause-apps.tsx': 'all apps, from Screen time',
  './(app)/settings/pause-question.tsx': 'what the question page shows, from Screen time',
  './(app)/settings/pause-steps.tsx': 'setting up an app on an iPhone, from Screen time',
  './(app)/account/email.tsx': 'from Account',
  './(app)/account/email-code.tsx': 'a step of changing the email',
  './(app)/account/delete/confirm.tsx': 'a step of deleting the account',
  './(app)/account/delete/code.tsx': 'a step of deleting the account',
  './(app)/way-back.tsx': 'after going back a version of the reminders',
};

describe('every page can be found', () => {
  const signedIn = ROUTES.filter((r) => r.file.startsWith('./(app)/'));

  it.each(signedIn.map((r) => [r.file, r.url]))('%s', (file, url) => {
    const found = ALL.some((p) => path(p.href) === path(url));
    // One or the other: a page in both lists has a line too many
    expect([file, found]).toEqual([file, !(file in LEFT_OUT)]);
  });

  it('names no page that has gone', () => {
    const files = signedIn.map((r) => r.file);
    expect(Object.keys(LEFT_OUT).filter((f) => !files.includes(f))).toEqual([]);
  });
});

it('gives every place an id of its own', () => {
  expect(new Set(ALL.map((p) => p.id)).size).toBe(ALL.length);
});

it('keeps Quick to one row of tools and two of logs', () => {
  expect(GROUPS.find((g) => g.id === 'now')!.places).toHaveLength(4);
  expect(LOG_FIRST + 1).toBe(8);
});

it('takes a new section of Growth in by itself', () => {
  const [added] = growthPlaces([{ id: 'medicine', label: 'Medicine' }]);
  expect(added).toMatchObject({ title: 'Medicine', href: '/growth?section=medicine' });
  expect(findPlaces([{ id: 'growth', title: 'Growth', places: [added!] }], 'medic')).toEqual([added]);
});

describe('what someone types', () => {
  const groups = groupsFor({ excused: true, code: true, key: true, pause: true });
  const first = (typed: string) => findPlaces(groups, typed)[0]?.id;

  it.each([
    ['qibla', 'qibla'],
    ['screen time', 'pause'],
    ['instagram', 'pause'],
    ['kaaba', 'qibla'],
    ['Kibla', 'qibla'],
    ['mecca direction', 'qibla'],
    ['where is the qibla', 'qibla'],
    ['which way do I pray', 'qibla'],
    ['quran', 'read'],
    ['Qur’ān', 'read'],
    ['koran', 'read'],
    ['tasbih', 'dhikr'],
    ['tasbeh', 'dhikr'],
    ['alarm', 'reminders'],
    ['notifcations', 'reminders'],
    ['period', 'excused'],
    ['travel', 'place'],
    ['moved house', 'place'],
    ['hanafi', 'asr'],
    ['sign out', 'account'],
    ['log out', 'account'],
    ['change my password', 'password'],
    ['sadaqah', 'log-giving'],
    ['tahajjud', 'log-other-prayer'],
    ['medicine', 'growth-health'],
    ['63 years', 'ahead'],
    ['stats', 'rhythm'],
    ['delete account', 'delete'],
    ['bookm', 'bookmarks'],
  ])('“%s” finds %s first', (typed, id) => expect(first(typed)).toBe(id));

  it('finds nothing for nothing, and says so for words it doesn’t know', () => {
    expect(findPlaces(groups, '  ')).toEqual([]);
    expect(findPlaces(groups, 'xylophone')).toEqual([]);
  });

  it('leaves out what isn’t for them', () => {
    const others = groupsFor({ excused: false, code: false, key: false, pause: false });
    expect(findPlaces(others, 'excused days')).toEqual([]);
    expect(findPlaces(others, 'recovery code')).toEqual([]);
  });
});
