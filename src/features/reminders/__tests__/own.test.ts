import type { OwnList } from '@/api/own';
import type { PrayerTimesConfig } from '@/api/prayer-times';
import { ownDoneOn, ownKey, thingsToRemind, type RemindedThing } from '../own';
import { makePlan, type PlanInput, type PlanItem } from '../plan';
import { DEFAULTS, type ReminderSettings } from '../settings';

/** Reminders for things in the person's own lists. */
jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => ({ getString: () => undefined, set: () => undefined, remove: () => undefined, clear: () => undefined }) }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

/** Tuesday 22 December 2026, 14:00. */
const TODAY = '2026-12-22';
const ALL = [0, 1, 2, 3, 4, 5, 6];
const CONFIG = {
  id: 'c', calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: null, manualFajr: null, manualZuhr: null, manualAsr: null, manualMaghrib: null, manualIsha: null,
  fajrAdjustment: 0, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: 0, lastFetchedAt: null,
} as PrayerTimesConfig;
const thing = (id: string, name: string, more: Partial<RemindedThing> = {}): RemindedThing => ({ id, name, kind: 'DONE', when: { days: ALL }, perDay: 1, listId: 'l', ...more });
const TABLET = thing('t', 'Vitamin D');
const DROPS = thing('d', 'Eye drops', { perDay: 2 });
const own = (over: Partial<PlanInput> = {}, reminders: ReminderSettings['own'] = {}, settings: Partial<ReminderSettings> = {}): PlanItem[] =>
  makePlan({ now: new Date(2026, 11, 22, 14, 0), owner: 'me', place: { latitude: 28.61, longitude: 77.21, timezone: 'Asia/Kolkata' }, config: CONFIG, times: null, routine: [], today: null, done: [], skipped: [], own: [TABLET, DROPS], settings: { ...DEFAULTS, on: true, offered: true, own: reminders, ...settings }, ...over }).items.filter((x) => x.channel === 'own');
const on = (items: PlanItem[], day: string) => items.filter((x) => x.at.startsWith(day));

it('comes at the times that were chosen, late at night too, and never for something without one', () => {
  const items = own({}, { d: { at: ['23:40', '08:00'], named: true } });
  expect(on(items, '2026-12-23').map((x) => [x.at.slice(11), x.title])).toEqual([['08:00', 'Eye drops'], ['23:40', 'Eye drops']]);
  expect(items.some((x) => x.title === 'Vitamin D')).toBe(false);
  expect(on(items, '2026-12-23')[0]!.actions.map((a) => a.title)).toEqual(['Done', 'Not today']);
});

it('names nothing on a lock screen unless it was told to', () => {
  const said = (items: PlanItem[]) => JSON.stringify(on(items, '2026-12-23').map(({ title, body, actions }) => [title, body, actions]));
  expect(said(own({}, { t: { at: ['09:00'], named: false } }))).not.toMatch(/Vitamin/);
  expect(said(own({}, { t: { at: ['09:00'], named: true } }, { discreet: true }))).not.toMatch(/Vitamin/);
  // One that isn't named hides those it comes with
  expect(said(own({}, { t: { at: ['09:00'], named: false }, d: { at: ['09:00'], named: true } }))).not.toMatch(/Vitamin|drops/);
  expect(said(own({}, { t: { at: ['09:00'], named: true } }))).toMatch(/Vitamin D/);
});

it('says nothing about missing, taking, or how much', () => {
  const items = own({ own: [TABLET, DROPS, thing('w', 'Weight', { kind: 'AMOUNT' })] }, { t: { at: ['09:00'], named: true }, d: { at: ['09:00', '21:00'], named: true }, w: { at: ['07:00'], named: false } });
  expect(JSON.stringify(items.map(({ title, body, changed, actions }) => [title, body, changed, actions]))).not.toMatch(/miss|forgot|dose|take|late|overdue/i);
});

it('is quiet once it is logged: the first of two, then the second', () => {
  const at = { d: { at: ['15:00', '21:00'], named: true } };
  const entry = { itemId: 'd' } as never;
  expect(on(own({}, at), TODAY)).toHaveLength(2);
  expect(on(own({ done: ownDoneOn(TODAY, { own: [entry] }) }, at), TODAY).map((x) => x.at.slice(11))).toEqual(['21:00']);
  expect(on(own({ done: ownDoneOn(TODAY, { own: [entry, entry] }) }, at), TODAY)).toEqual([]);
  expect(on(own({ skipped: [ownKey(TODAY, 'd', 1)] }, at), TODAY).map((x) => x.at.slice(11))).toEqual(['15:00']);
});

it('comes only on its days, on excused days too, and a number is logged in the app', () => {
  const items = own({ own: [thing('t', 'Weight', { kind: 'AMOUNT', when: { days: ALL, every: { days: 2, from: TODAY } } })], excused: () => true }, { t: { at: ['20:00'], named: true } });
  expect(items.slice(0, 3).map((x) => x.at.slice(0, 10))).toEqual(['2026-12-22', '2026-12-24', '2026-12-26']);
  expect(items[0]!.actions).toHaveLength(1);
});

it('leaves room for the prayers: twelve a day at most', () => {
  const many = Array.from({ length: 20 }, (_, i) => thing(`m${i}`, `Thing ${i}`));
  const items = own({ own: many }, Object.fromEntries(many.map((m, i) => [m.id, { at: [`${String(i + 1).padStart(2, '0')}:15`], named: true }])));
  expect(on(items, '2026-12-23')).toHaveLength(12);
});

it('forgets what was put away, or is for no set day', () => {
  const item = (id: string, more: object = {}) => ({ id, name: id, kind: 'DONE', when: { days: ALL }, perDay: 1, archivedAt: null, ...more });
  const lists = [{ id: 'l', archivedAt: null, items: [item('a'), item('b', { archivedAt: 'x' }), item('c', { when: null })] }, { id: 'm', archivedAt: 'x', items: [item('d')] }] as unknown as OwnList[];
  expect(thingsToRemind(lists).map((t) => t.id)).toEqual(['a']);
});
