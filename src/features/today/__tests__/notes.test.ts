import { choose, type TodayNote } from '../notes';

const note = (id: string, more: Partial<TodayNote> = {}): TodayNote => ({ id, icon: 'bell', title: id, words: '', ...more });
const DAY = '2026-12-28';

it('one stands over the day, the first that matters and isn’t closed', () => {
  const notes = [note('welcome'), note('key:save'), note('friday')];
  expect(choose(notes, {}, DAY)).toBe('welcome');
  expect(choose(notes, { welcome: '2026-12-01' }, DAY)).toBe('key:save');
  expect(choose(notes, { welcome: '2026-12-01', 'key:save': '2026-12-02', friday: '2026-12-25' }, DAY)).toBeNull();
});

it('after closing one, the page is quiet for the rest of the day', () => {
  expect(choose([note('friday')], { 'key:save': DAY }, DAY)).toBeNull();
  // What couldn't load doesn't count, and neither does what is closed on a sheet of its own
  expect(choose([note('friday')], { 'load:today': null }, DAY)).toBe('friday');
});

it('one that comes back does so after its days, and not before', () => {
  const save = [note('key:save', { again: 7 })];
  expect(choose(save, { 'key:save': '2026-12-22' }, DAY)).toBeNull();
  expect(choose(save, { 'key:save': '2026-12-21' }, DAY)).toBe('key:save');
  expect(choose([note('friday')], { friday: '2026-12-01' }, DAY)).toBeNull();
});

it('nothing comes up in the place of one that couldn’t wait', () => {
  const notes = [note('load:today', { now: true }), note('friday')];
  expect(choose(notes, {}, DAY)).toBeNull();
  expect(choose(notes, { 'load:today': null }, DAY)).toBe('friday');
});
