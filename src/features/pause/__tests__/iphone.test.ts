import fs from 'fs';
import path from 'path';
import type { Chosen } from '../../../../modules/pause/iphone';
import { applePlanFrom, lines, withChosen } from '../iphone';
import { DEFAULTS } from '../settings';
import { goesOn, shortcutPlanFrom } from '../shortcut';
import { IPHONE_HAS_IT } from '../words';

jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => jest.requireActual('@/services/kv-storage').memoryStorage() }));
const app = (id: string): Chosen => ({ kind: 'app', id });
const NONE = { on: false, apps: {}, limits: {} };

it('gives Apple’s part each app’s own rule, by its sealed name', () => {
  expect(applePlanFrom(DEFAULTS)).toMatchObject({ on: false, apps: [], limits: {}, openFor: 15, choices: [5, 15, 30], more: 10, cards: [], prayers: null });
  expect(applePlanFrom({ ...DEFAULTS, on: true, apps: { a: '', b: '' }, limits: { b: 60 } })).toMatchObject({ on: true, apps: ['a', 'b'], limits: { b: { minutes: 60, title: 'Your 1 hour for today is over' } } });
});

it('puts what they chose under the question, and nothing where it would be the breathing circle', () => {
  expect(lines({ ...DEFAULTS, offer: 'breath' })).toEqual([]);
  expect(lines({ ...DEFAULTS, offer: 'words', words: ' ' })).toEqual([]);
  expect(lines({ ...DEFAULTS, offer: 'words', words: 'Call Nani' })).toEqual(['Call Nani']);
  expect(lines({ ...DEFAULTS, offer: 'dhikr' })[0]).toMatch(/^[^a-z]+\nSubhanallah\. 3 times, if you’d like to$/i);
  // The translation's own line has to stay with it
  for (const line of lines({ ...DEFAULTS, offer: 'verse' })) expect(line).toMatch(/\n\nQuran \d+:\d+ · .+QuranEnc\.com$/);
});

it('asks first before whatever is new in Apple’s list, and forgets what was taken out', () => {
  const one = withChosen(NONE, [], [app('a'), app('b')])!;
  expect(one).toEqual({ on: true, apps: { a: '', b: '' }, limits: {} });
  const limited = { ...one, limits: { a: 30 } };
  expect(withChosen(limited, [app('a'), app('b')], [app('a'), app('c')])).toEqual({ on: true, apps: { a: '', c: '' }, limits: { a: 30 } });
  expect(withChosen(limited, [app('a'), app('b')], [])).toEqual(NONE);
  // One that opens as usual stays so when they look at the list again
  expect(withChosen({ ...NONE, on: true, apps: { a: '' } }, [app('a'), app('b')], [app('a'), app('b')])).toBeNull();
});

it('doesn’t bring back what was turned off with it', () => {
  const off = { on: false, apps: { a: '' }, limits: { a: 30 } };
  expect(withChosen(off, [app('a')], [app('a')])).toBeNull();
  expect(withChosen(off, [app('a')], [app('a'), app('b')])).toEqual({ on: true, apps: { b: '' }, limits: {} });
});

it('lets the automation in Shortcuts go on until they chose an app in Apple’s list, and never asks twice', () => {
  const older = { ...DEFAULTS, on: true };
  expect(goesOn(older)).toBe(true);
  expect(shortcutPlanFrom(older).on).toBe(true);
  expect(applePlanFrom(older).apps).toEqual([]);
  const moved = { ...older, ...withChosen(older, [], [app('a')]) };
  expect(shortcutPlanFrom(moved).on).toBe(false);
  expect(shortcutPlanFrom({ ...moved, on: false }).on).toBe(false);
});

/** The website and the phone say what is true only while these two agree. */
it('says that the iPhone has it exactly when the build has Apple’s Screen Time', () => {
  const { plugins } = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../app.json'), 'utf8')).expo as { plugins: (string | [string, { screenTime?: boolean }])[] };
  const ours = plugins.find((p) => Array.isArray(p) && p[0].endsWith('with-pause-iphone')) as [string, { screenTime: boolean }];
  expect(ours[1].screenTime).toBe(IPHONE_HAS_IT);
});
