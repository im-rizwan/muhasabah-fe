import type { RoutineItem, RoutinePart, RoutineSpot } from '@/api/routine';
import { arrangementOf, byPlace, keptFromBar, sequenceOf, shareOut, spotForNew, spotOf, step } from '../order';
import { placeWords } from '../order-words';

let n = 0;
const item = (id: string, part: RoutinePart = 'ANY', spot?: RoutineSpot, over: Partial<RoutineItem> = {}): RoutineItem => ({
  id, part, ...(spot && { spot }), kind: 'CUSTOM', name: id, refId: null, sortOrder: n++, archivedAt: null, createdAt: '2026-12-01T00:00:00.000Z', spans: [], ...over,
});
beforeEach(() => {
  n = 0;
});
const day = (items: RoutineItem[]) => sequenceOf(items).join(' ');
/** The items as they are once an arrangement is saved. */
const saved = (items: RoutineItem[], sequence: readonly string[]): RoutineItem[] => {
  const { ids, spots } = arrangementOf(sequence, items);
  return items.map((i) => ({ ...i, sortOrder: ids.indexOf(i.id), ...(spots[i.id] && { spot: spots[i.id] }) }));
};

it('until someone puts it in order, a habit stands where its part of the day is', () => {
  const items = [item('a'), item('eve', 'EVENING'), item('m', 'MORNING'), item('b'), item('d', 'DAY')];
  expect(day(items)).toBe('FAJR m a ZUHR d ASR b MAGHRIB eve ISHA');
  expect([...items].sort(byPlace).map((i) => i.id)).toEqual(['m', 'd', 'a', 'b', 'eve']);
});

it('stays in the order it was put in, whatever is asked on a day', () => {
  const items = [item('a'), item('b'), item('c'), item('m', 'MORNING')];
  const put = saved(items, ['b', 'FAJR', 'm', 'ZUHR', 'ASR', 'c', 'a', 'MAGHRIB', 'ISHA']);
  expect(day(put)).toBe('b FAJR m ZUHR ASR c a MAGHRIB ISHA');
  // Without c today, a is still after Asr
  expect(day(put.filter((i) => i.id !== 'c'))).toBe('b FAJR m ZUHR ASR a MAGHRIB ISHA');
  expect([...put].sort(byPlace).map((i) => i.id)).toEqual(['b', 'm', 'c', 'a']);
  // Tasks and lists beside it go where there is room, and move nothing
  const bar = shareOut([...put].sort(byPlace).concat(item('task')));
  expect(bar.ASR.map((i) => i.id)).toEqual(['c', 'a']);
  expect(bar.ZUHR.map((i) => i.id)).toEqual(['task']);
});

it('a part of the day chosen since goes before a place in another one', () => {
  expect([spotOf({ part: 'DAY', spot: 'ASR' }), spotOf({ part: 'EVENING', spot: 'ASR' }), spotOf({ part: 'ANY', spot: 'ASR' }), spotOf({ part: 'ANY' })]).toEqual(['ASR', 'MAGHRIB', 'ASR', null]);
});

it('one that is paused keeps its place behind the one it stood behind', () => {
  const items = saved([item('a'), item('b'), item('c')], ['FAJR', 'a', 'b', 'c', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA']);
  const [a, b, c] = items as [RoutineItem, RoutineItem, RoutineItem];
  // b isn't shown, and c goes before a, then a away to Asr
  const moved = saved([a, b, c], step(sequenceOf([a, c]), 'c', -1));
  expect(day(moved)).toBe('FAJR c a b ZUHR ASR MAGHRIB ISHA');
  const away = saved(moved, ['FAJR', 'c', 'ZUHR', 'ASR', 'a', 'MAGHRIB', 'ISHA']);
  expect(day(away)).toBe('FAJR c b ZUHR ASR a MAGHRIB ISHA');
});

it('goes one place at a time past habits and prayers, and no further than the ends', () => {
  const start = ['a', 'FAJR', 'b', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'];
  expect(step(start, 'b', -1).join(' ')).toBe('a b FAJR ZUHR ASR MAGHRIB ISHA');
  expect(step(start, 'a', -1)).toBe(start);
  expect(step(['FAJR', 'a'], 'a', 1)).toEqual(['FAJR', 'a']);
  expect([placeWords(start, 'a'), placeWords(['FAJR', 'a', 'b', 'ZUHR'], 'b')]).toEqual(['Before Fajr', 'After Fajr, 2 of 2']);
});

it('a new one joins a routine in order without moving anything', () => {
  expect(spotForNew('ANY', [item('a')])).toBeUndefined();
  const put = saved([item('a'), item('b')], ['FAJR', 'a', 'ZUHR', 'b', 'ASR', 'MAGHRIB', 'ISHA']);
  expect([spotForNew('ANY', put), spotForNew('EVENING', put)]).toEqual(['ASR', 'MAGHRIB']);
});

describe('kept from Today’s bar', () => {
  const items = () => [item('a'), item('b'), item('off')];
  // `off` isn't for today, so the bar shares the other two out by themselves, beside a task
  const bar = ['FAJR', 'a', 'ZUHR', 'b', 'ASR', 'task', 'MAGHRIB', 'ISHA'];

  it('the others stay where they are seen to be', () => {
    const kept = keptFromBar(items(), bar, ['FAJR', 'ZUHR', 'b', 'ASR', 'task', 'a', 'MAGHRIB', 'ISHA'], 'a')!;
    expect(kept.spot).toBe('ASR');
    expect(kept.sequence.filter((k) => k !== 'off').join(' ')).toBe('FAJR ZUHR b ASR a MAGHRIB ISHA');
    expect(kept.before.filter((k) => k !== 'off').join(' ')).toBe('FAJR a ZUHR b ASR MAGHRIB ISHA');
    expect(kept.sequence).toContain('off');
  });
  it('goes behind the one it was put behind', () => {
    const kept = keptFromBar(items(), bar, ['FAJR', 'ZUHR', 'b', 'a', 'ASR', 'task', 'MAGHRIB', 'ISHA'], 'a')!;
    expect(kept.sequence.join(' ')).toContain('ZUHR b a');
  });
  it('one that isn’t of the routine can’t be', () => {
    expect(keptFromBar(items(), bar, bar, 'task')).toBeNull();
  });
});
