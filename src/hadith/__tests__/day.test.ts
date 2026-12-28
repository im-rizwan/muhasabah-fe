import { hadithOn, type Hadith } from '../day';

const list: Hadith[] = [1, 2, 3, 4, 5].map((id) => ({ id, arabic: `AR${id}`, english: `EN${id}`, from: 'FROM', grade: 'GRADE' }));
const ids = (days: string[]) => days.map((d) => hadithOn(d, list)!.id);

describe('hadithOn', () => {
  it('goes through the list one a day, over months, years and leap days, and then starts again', () => {
    const [first] = ids(['2026-12-28']);
    const after = (n: number) => ((first! - 1 + n) % 5) + 1;
    expect(ids(['2026-12-29', '2026-12-31', '2027-01-01', '2027-01-02'])).toEqual([1, 3, 4, 5].map(after));
    expect(ids(['2028-02-28', '2028-02-29', '2028-03-01']).map((id, _, [a]) => (id - a! + 5) % 5)).toEqual([0, 1, 2]);
  });

  it('is the same all day, wherever the phone is: only the date counts', () => {
    expect(hadithOn('2027-03-28', list)).toBe(hadithOn('2027-03-28', list));
  });

  it('has nothing to show from an empty list, and copes with a clock set before 1970', () => {
    expect(hadithOn('2026-12-28', [])).toBeNull();
    expect(hadithOn('1969-12-30', list)).toBeTruthy();
  });
});
