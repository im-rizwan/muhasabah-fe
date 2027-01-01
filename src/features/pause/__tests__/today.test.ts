import type { PauseStatus } from '../../../../modules/pause';
import { notWords, rulesToday } from '../today';

const NOW = Date.parse('2026-12-14T14:00:00Z');
const FINE = { use: true, over: true, running: true, background: true, restricted: false, maker: 'google', missed: null, shown: 0, looked: 0, saw: null, sawAt: 0, noted: '[]', trouble: '', turnedBack: '{}' } as unknown as PauseStatus;
const says = (names: string[], { on = true, limits = {} as Record<string, number>, status = FINE, not = 0 } = {}) =>
  rulesToday(status, { on, limits, apps: Object.fromEntries(names.map((n) => [n, n])) } as never, not, NOW);

describe('what Today says about the apps they chose', () => {
  it('offers it while there is none, or while it is off', () => {
    expect(says([]).title).toBe('Let an app ask you first');
    expect(says(['Instagram'], { on: false }).title).toBe('Let an app ask you first');
  });
  it('names a few, and counts more', () => {
    expect(says(['Instagram'])).toEqual({ title: '1 app asks you before it opens', words: 'Instagram' });
    expect(says(['A', 'B', 'C']).words).toBe('A, B and C');
    expect(says(['A', 'B', 'C', 'D'])).toEqual({ title: '4 apps ask you before they open', words: 'A, B and 2 more' });
  });
  it('tells those that ask from those with a time for the day', () => {
    expect(says(['A', 'B', 'C'], { limits: { C: 30 } })).toEqual({ title: '2 apps ask you before they open', words: '1 app has a time for the day.' });
    expect(says(['A'], { limits: { A: 30 } }).title).toBe('1 app has a time for the day');
  });
  it('never says they are asked when the phone keeps it from working', () => {
    expect(says(['A'], { status: { ...FINE, over: false } })).toMatchObject({ title: 'Your apps don’t ask you yet', wrong: true });
  });
  it('speaks of what they decided, and says nothing when there is nothing', () => {
    expect([0, 1, 2, 5].map(notWords)).toEqual([null, 'Once today you decided not to open one.', 'Twice today you decided not to open one.', '5 times today you decided not to open one.']);
    expect(says(['A'], { not: 2 }).words).toBe('Twice today you decided not to open one.');
  });
});
