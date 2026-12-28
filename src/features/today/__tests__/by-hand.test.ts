import { amountsTo } from '../by-hand';
import { placed } from '../moved';

it('the stops on the way up are numbers people count in, with what it is at among them', () => {
  expect(amountsTo(5, 1)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(amountsTo(20, 0)).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
  expect(amountsTo(20, 7, 0, 5)).toEqual([0, 5, 7, 10, 15, 20]);
  expect(amountsTo(30, 0)).toEqual([0, 5, 10, 15, 20, 25, 30]);
  expect(amountsTo(300, 100)).toEqual([0, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300]);
  expect(amountsTo(33, 0)).toEqual([0, 5, 10, 15, 20, 25, 30, 33]);
  expect(amountsTo(8000, 1200)).toHaveLength(10);
  // What was logged elsewhere can't be taken back by a pull
  expect(amountsTo(4, 3, 2)).toEqual([2, 3, 4]);
  for (const n of [1, 2, 3, 7, 13, 40, 99, 100, 450, 10_000, 99_999]) expect(amountsTo(n, 0).length).toBeLessThan(15);
});

it('a moved thing stands behind the one it was put behind, for as long as that is there', () => {
  const day = ['Fajr', 'gym', 'Dhuhr', 'read', 'Asr'].map((id) => ({ id }));
  const names = (moves: Parameters<typeof placed>[1], of = day) => placed(of, moves).map((p) => p.id).join(' ');
  expect(names([{ id: 'gym', after: 'Asr' }])).toBe('Fajr Dhuhr read Asr gym');
  expect(names([{ id: 'gym', after: 'read' }, { id: 'read', after: 'Fajr' }])).toBe('Fajr read Dhuhr gym Asr');
  expect(names([{ id: 'read', after: null }])).toBe('read Fajr gym Dhuhr Asr');
  expect(names([{ id: 'gym', after: 'gone' }, { id: 'left', after: 'Fajr' }])).toBe('Fajr gym Dhuhr read Asr');
});
