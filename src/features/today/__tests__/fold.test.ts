import { arrivalOf, folded, type FoldItem } from '../fold';

const row = (id: string, done = false): FoldItem => ({ id, done, draw: () => null });
const ids = (rows: FoldItem[]) => rows.map((r) => r.id).join('');
const look = (now: FoldItem[], came: FoldItem[], show = 3) => {
  const { first, hidden, behind } = folded(now, arrivalOf(came), show);
  return [ids(first), ids(hidden), ids(behind)];
};
const list = (words: string) => [...words].map((c) => row(c.toLowerCase(), c !== c.toLowerCase()));

describe('what of a list stands on Today', () => {
  it('is the first few still open, with the rest and what was done one press away', () => {
    expect(look(list('abCdefg'), list('abCdefg'))).toEqual(['abd', 'efg', 'c']);
  });
  it('doesn’t hide a single one: the line that says so would take its room', () => {
    expect(look(list('abcd'), list('abcd'))).toEqual(['abcd', '', '']);
  });
  it('keeps the place of one ticked meanwhile, and of one taken back', () => {
    expect(look(list('aBcdef'), list('abcdef'))).toEqual(['abc', 'def', '']);
    expect(look(list('abcdef'), list('Abcdef'))).toEqual(['bcd', 'ef', 'a']);
  });
  it('always shows one that was added since they came, wherever it stands', () => {
    expect(look(list('abcdefz'), list('abcdef'))).toEqual(['abcz', 'def', '']);
  });
  it('is empty when everything was done, and all of it is one press away', () => {
    expect(look(list('ABC'), list('ABC'))).toEqual(['', '', 'abc']);
  });
});
