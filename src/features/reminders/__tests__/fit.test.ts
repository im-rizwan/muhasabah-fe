import { inGlasses, isFood, isToAvoid, reminderFrom, suggest, timesADay, waysFor, windowOf, type Habit } from '../fit';
import { atLevel, LEVEL_IDS } from '../levels';
import { DEFAULTS, settingsFrom } from '../settings';

jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => ({ getString: () => undefined, set: () => undefined, remove: () => undefined, clear: () => undefined }) }));

const { quiet } = DEFAULTS;
const habit = (name: string, over: Partial<Habit> = {}): Habit => ({ kind: 'CUSTOM', unit: 'TIMES', target: 1, name, part: 'ANY', ...over });

describe('what suits a habit', () => {
  it.each([
    ['water in glasses', habit('Drink water', { kind: 'FOOD', unit: 'COUNT', target: 8, word: 'glasses' }), { way: 'SPREAD' }],
    ['water as a habit of their own', habit('4L of water', { unit: 'COUNT', target: 4, word: 'liters' }), { way: 'SPREAD' }],
    ['steps walked', habit('Walk', { kind: 'MOVEMENT', unit: 'WALKED', target: 8000 }), { way: 'SPREAD' }],
    ['a medicine three times a day', habit('Tablets', { unit: 'COUNT', target: 3, word: 'tablets' }), { way: 'TIMES', at: ['08:00', '14:00', '20:00'] }],
    ['a vitamin', habit('Vitamin D'), { way: 'TIMES', at: ['08:00'] }],
    ['morning adhkar', habit('Morning adhkar', { kind: 'DHIKR', part: 'MORNING' }), { way: 'PRAYER', after: ['FAJR'] }],
    ['evening adhkar', habit('Evening adhkar', { kind: 'DHIKR', part: 'EVENING' }), { way: 'PRAYER', after: ['ASR'] }],
    ['Witr', habit('Witr', { kind: 'OTHER_PRAYER', part: 'EVENING' }), { way: 'PRAYER', after: ['ISHA'] }],
    ['Duha', habit('Duha', { kind: 'OTHER_PRAYER', part: 'MORNING' }), { way: 'TIMES', at: ['09:30'] }],
    ['a fast', habit('Fast', { kind: 'FASTING' }), { way: 'EVE' }],
    ['sleep', habit('Sleep', { kind: 'SLEEP', unit: 'MINUTES', target: 420 }), { way: 'TIMES', at: ['22:00'] }],
    ['Quran', habit('Quran', { kind: 'QURAN', unit: 'PAGES', target: 2 }), null],
    ['a call', habit('Call my mother'), null],
    ['something to avoid', habit('No sugar', { kind: 'FOOD' }), null],
  ])('%s', (_, of, suits) => {
    expect(suggest(of, quiet)).toEqual(suits);
    // What is suggested can be chosen, and comes first
    expect(waysFor(of, quiet)[0]).toBe(suits?.way ?? null);
  });

  it('knows what someone stays away from by how it begins, and only where it is done or not', () => {
    for (const name of ['No sugar', 'Quit smoking', 'Don’t scroll in bed', 'Less coffee', 'avoid gossip']) expect(isToAvoid(habit(name))).toBe(true);
    for (const name of ['Notes', 'Nothing left on my desk', 'Lesson', 'Stopwatch run']) expect(isToAvoid(habit(name))).toBe(false);
    expect(isToAvoid(habit('Less than 2 coffees', { unit: 'COUNT', target: 2 }))).toBe(false);
  });

  it('never offers "through the day" for what is done at once', () => {
    for (const of of [habit('Call'), habit('Sleep', { kind: 'SLEEP', unit: 'MINUTES', target: 420 }), habit('Adhkar', { kind: 'DHIKR', unit: 'STEPS', target: 5 })]) expect(waysFor(of, quiet)).not.toContain('SPREAD');
  });

  it('counts litres in glasses, which can be logged one at a time', () => {
    expect(inGlasses({ unit: 'COUNT', word: 'liters', target: 4 })).toEqual({ word: 'glasses', target: 16 });
    expect(inGlasses({ unit: 'COUNT', word: 'L', target: 2 })).toEqual({ word: 'glasses', target: 8 });
    expect(inGlasses({ unit: 'COUNT', word: 'glasses', target: 8 })).toBeNull();
  });
});

it('comes more often at a higher level, never more often than there is something to do, and shares the day with others like it', () => {
  const at = (level: (typeof LEVEL_IDS)[number]) => ({ ...DEFAULTS, ...atLevel(level, DEFAULTS) });
  expect(LEVEL_IDS.map((level) => timesADay({ way: 'SPREAD' }, 16, at(level)))).toEqual([2, 3, 4, 5, 6]);
  expect(timesADay({ way: 'SPREAD' }, 3, at('always'))).toBe(3);
  expect(timesADay({ way: 'SPREAD' }, 16, at('always'), 4)).toBe(3);
  expect(timesADay({ way: 'SPREAD', n: 7 }, 16, at('one'), 4)).toBe(7);
});

it('keeps well inside quiet hours, wherever those are', () => {
  expect(windowOf({ way: 'SPREAD' }, quiet)).toEqual({ from: 8 * 60 + 30, to: 20 * 60 + 30 });
  expect(windowOf({ way: 'SPREAD' }, { from: '00:30', to: '08:00' })).toEqual({ from: 9 * 60 + 30, to: 22 * 60 + 30 });
  expect(windowOf({ way: 'SPREAD', from: '10:00', to: '18:00' }, quiet)).toEqual({ from: 600, to: 1080 });
});

it('reads what an earlier version kept, and leaves alone what only a newer one knows', () => {
  expect(settingsFrom(JSON.stringify({ on: true, habits: { q: '18:40' } })).habits).toEqual({ q: { way: 'TIMES', at: ['18:40'] } });
  expect(reminderFrom({ way: 'MOON', at: ['08:00'] })).toBeNull();
  expect(reminderFrom({ way: 'TIMES', at: ['25:00', 7] })).toBeNull();
  expect(reminderFrom({ way: 'PRAYER', after: ['ISHA', 'FAJR', 'X'] })).toEqual({ way: 'PRAYER', after: ['FAJR', 'ISHA'] });
});

it('knows food by its words too, because counted food is kept as a habit of their own', () => {
  const own = (name: string, word?: string) => ({ kind: 'CUSTOM' as const, name, ...(word ? { word } : null) });
  for (const h of [own('Eat fruit'), own('Greens', 'servings'), own('Drink more'), own('Stay fresh', 'glasses')]) expect(isFood(h)).toBe(true);
  for (const h of [own('Call Nani'), own('Repeat the lesson'), own('Threat model', 'pages'), own('Teach', 'words')]) expect(isFood(h)).toBe(false);
});
