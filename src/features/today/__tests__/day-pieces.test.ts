import type { PrayerStatus } from '@/components/ui/PrayerLog';
import type { DueRow } from '@/features/own/logic';
import type { DayItem } from '@/features/routine/logic';
import { dayCount, dayPieces, ownThings, routineThings, type DayThing, type PiecesInput } from '../day-pieces';
import { PRAYER_LABEL, SLOTS, type DayPrayer } from '../prayers';

const five = (...statuses: PrayerStatus[]) => SLOTS.map(({ slot }, i) => ({ slot, label: PRAYER_LABEL[slot], time: '6:04 PM', status: statuses[i] ?? 'upcoming' }) as DayPrayer);
const thing = (name: string, part: DayThing['part'] = 'ANY', over: Partial<DayThing> = {}): DayThing => ({ id: name, name, part, amount: 0, done: false, words: null, onPress: () => undefined, onOpen: () => undefined, hand: null, ...over });
const day = (over: Partial<PiecesInput> = {}) => dayPieces({ day: '2026-12-14', onAnswer: () => null, prayers: five(), words: [], onPrayer: () => undefined, onOpenPrayer: () => undefined, things: [], ...over });
const names = (over: Partial<PiecesInput>) => day(over).map((p) => p.name).join(' ');

describe('the order of the day', () => {
  it('stands each thing after the prayer its part of the day begins with', () => {
    expect(names({ things: [thing('adhkar', 'MORNING'), thing('walk', 'DAY'), thing('read', 'EVENING')] })).toBe('Fajr adhkar Dhuhr walk Asr Maghrib read Isha');
  });

  it('shares what can be done at any time out between the prayers, in its own order, to where there is room', () => {
    expect(names({ things: ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => thing(n)) })).toBe('Fajr a b Dhuhr c d Asr e Maghrib f Isha');
    expect(names({ things: [thing('m1', 'MORNING'), thing('m2', 'MORNING'), thing('a'), thing('b'), thing('c')] })).toBe('Fajr m1 m2 Dhuhr a Asr b Maghrib c Isha');
  });

  it('asks no prayer on an excused day, and is empty with nothing else', () => {
    expect(names({ prayers: [], things: [thing('read', 'EVENING'), thing('a'), thing('adhkar', 'MORNING')] })).toBe('adhkar a read');
    expect(day({ prayers: [] })).toEqual([]);
  });

  it('begins with last night’s Isha while it can be prayed', () => {
    const onMark = jest.fn();
    const onRowPress = jest.fn();
    const [isha, fajr] = day({ lastNight: { prayer: five('prayed', 'prayed', 'prayed', 'prayed', 'open')[4]!, onMark, onRowPress, answer: () => null } });
    expect(isha).toMatchObject({ name: 'Isha, last night', short: 'Isha', state: 'due', words: 'Not logged yet', action: 'Log Isha as prayed' });
    isha!.onPress();
    expect(onMark).toHaveBeenCalled();
    isha!.onOpen();
    expect(onRowPress).toHaveBeenCalledTimes(1);
    expect(fajr!.name).toBe('Fajr');
  });
});

describe('what a sweep picks up', () => {
  const answered = jest.fn((_index: number, _status: string) => null);
  const all = day({ prayers: five('prayed', 'missed', 'open', 'open'), words: [{ due: false }, { due: false }, { due: false }, { due: true }], onAnswer: answered });

  it('is a prayer whose time has come and that isn’t logged, and no other', () => {
    expect(all.filter((p) => p.paints).map((p) => p.name)).toEqual(['Asr', 'Maghrib']);
    expect(all.filter((p) => p.answer).map((p) => p.name)).toEqual(['Asr', 'Maghrib']);
  });

  it('never logs it: a prayer has nothing that does it in one go, only an answer', () => {
    expect(all.every((p) => p.to === null)).toBe(true);
    expect(answered).not.toHaveBeenCalled();
    all[2]!.answer!('later');
    expect(answered).toHaveBeenCalledWith(2, 'later');
  });
});

describe('where a thing stands', () => {
  it('says it of a prayer as its row does, and never offers what can’t be done yet', () => {
    const pieces = day({ prayers: five('prayed', 'later', 'missed', 'open'), words: [{ due: false }, { due: false }, { due: false }, { due: true }] });
    expect(pieces.map((p) => [p.state, p.words, p.action])).toEqual([
      ['done', 'Prayed', 'Take back Fajr'],
      ['done', 'Prayed later', 'Take back Dhuhr'],
      ['missed', 'Can still be made up', 'Open Asr'],
      ['due', 'Now · Not logged yet', 'Log Maghrib as prayed'],
      ['later', 'Begins at 6:04 PM', null],
    ]);
    expect(day({ prayers: five('madeUp') })[0]).toMatchObject({ state: 'done', words: 'Made up' });
  });

  it('has choices for everything but a prayer that is still to come', () => {
    const pieces = day({ prayers: five('prayed', 'missed', 'open'), things: [thing('walk'), thing('read', 'ANY', { done: true })] });
    expect(pieces.filter((p) => p.state !== 'later').map((p) => p.options)).toEqual(['Options for Fajr', 'Options for walk', 'Options for Dhuhr', 'Options for read', 'Options for Asr']);
    expect(pieces.filter((p) => p.state === 'later').map((p) => p.options)).toEqual([null, null]);
  });

  it('presses the prayer it stands for, wherever it stands', () => {
    const onPrayer = jest.fn();
    day({ onPrayer, things: [thing('a', 'MORNING'), thing('b', 'MORNING')] }).find((p) => p.name === 'Asr')!.onPress();
    expect(onPrayer).toHaveBeenCalledWith(2);
    const onOpenPrayer = jest.fn();
    day({ onOpenPrayer, things: [thing('a', 'MORNING')] }).find((p) => p.name === 'Asr')!.onOpen();
    expect(onOpenPrayer).toHaveBeenCalledWith(2);
  });

  it('fills a thing by how much of it is done, and wholly only once it is', () => {
    const [part, nearly, done] = day({ prayers: [], things: [thing('Quran', 'ANY', { amount: 0.4, words: '2 of 5 pages' }), thing('b', 'ANY', { amount: 0.999 }), thing('c', 'ANY', { amount: 0, done: true })] });
    expect(part).toMatchObject({ state: 'open', amount: 0.4, words: '2 of 5 pages', action: 'Quran is done' });
    expect(nearly!.amount).toBeLessThan(0.95);
    expect(done).toMatchObject({ state: 'done', amount: 1, words: 'Done', action: 'Take back c' });
  });

  it('takes from the routine what is asked today, and not what the week has enough of', () => {
    const row = (name: string, planned: boolean) => ({ item: { id: `local-${name}`, name, part: 'DAY' }, credit: { planned, kept: false, amount: 1, target: 4, span: { unit: 'TIMES', target: 4, word: null } } }) as unknown as DayItem;
    const toggle = jest.fn();
    const open = jest.fn();
    const things = routineThings([row('walk', true), row('fast', false)], (id) => id.replace('local-', 's-'), toggle, open, () => null as never);
    expect(things).toHaveLength(1);
    expect(things[0]).toMatchObject({ id: 's-walk', name: 'walk', part: 'DAY', amount: 0.25, done: false });
    things[0]!.onPress();
    expect(toggle).toHaveBeenCalledWith(expect.objectContaining({ item: expect.objectContaining({ name: 'walk' }) }));
    things[0]!.onOpen();
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ item: expect.objectContaining({ name: 'walk' }) }));
  });

  it('takes from their own lists what is for today, and says what a press does', () => {
    const list = { id: 'l', name: 'Health', archivedAt: null };
    const daily = { days: [0, 1, 2, 3, 4, 5, 6], every: null };
    const row = (name: string, over: object, logged = 0) => ({ list, item: { id: `local-${name}`, name, kind: 'DONE', perDay: 1, when: daily, archivedAt: null, ...over }, logged: Array(logged).fill({}) }) as unknown as DueRow;
    const toggle = jest.fn();
    const open = jest.fn();
    const things = ownThings([row('Vitamin D', { perDay: 2 }, 1), row('Weight', { kind: 'AMOUNT' }), row('Tablet', { perDay: 2 }, 2), row('Headache', { when: null }, 1)], '2026-12-28', (id) => id.replace('local-', 's-'), toggle, open, () => null as never);
    expect(things.map((t) => t.id)).toEqual(['s-Vitamin D', 's-Weight', 's-Tablet']);
    const [vitamin, weight, tablet] = day({ prayers: [], things });
    expect(vitamin).toMatchObject({ state: 'open', amount: 0.5, words: '1 of 2', action: 'Vitamin D is done' });
    // These open a sheet, so the button doesn't say that it ticks
    expect(weight).toMatchObject({ state: 'open', action: 'Log Weight' });
    expect(tablet).toMatchObject({ state: 'done', amount: 1, words: '2 of 2', action: 'Open Tablet' });
    things[1]!.onPress();
    expect(toggle).toHaveBeenCalledWith(expect.objectContaining({ item: expect.objectContaining({ name: 'Weight' }) }));
    things[2]!.onOpen();
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ item: expect.objectContaining({ name: 'Tablet' }) }));
  });
});

describe('how the day stands', () => {
  const said = (pieces: ReturnType<typeof day>, evening = false) => {
    const { number, words } = dayCount(pieces, evening);
    return [number, words].filter((w) => w !== null && w !== '').join(' ');
  };

  it('counts what is left, with nothing in it for a prayer that wasn’t prayed', () => {
    expect(said(day({ prayers: five('prayed', 'missed', 'open'), things: [thing('a')] }))).toBe('4 left');
    expect(said(day({ prayers: five('prayed', 'prayed', 'prayed', 'prayed', 'open') }), true)).toBe('1 left');
  });

  it('gives no sum of what wasn’t done on the evening of a hard day', () => {
    const hard = day({ prayers: five('missed', 'missed', 'open', 'prayed'), things: [thing('a'), thing('b')] });
    expect(said(hard, true)).toBe('1 done today');
    expect(said(hard)).toBe('4 left');
    expect(said(day({ prayers: five('open', 'open', 'open', 'open') }), true)).toBe('');
  });

  it('is whole with prayers made up as with any, and says what was done when only a prayer to make up is open', () => {
    expect(said(day({ prayers: five('madeUp', 'prayed', 'prayed', 'later', 'prayed') }), true)).toBe('All done');
    expect(said(day({ prayers: five('missed', 'prayed', 'prayed', 'prayed', 'prayed') }), true)).toBe('4 done today');
  });
});
