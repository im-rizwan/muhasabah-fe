import { limitsOf, loosens } from '../limits';
import { planFrom } from '../plan';
import { DEFAULTS } from '../settings';

jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => jest.requireActual('@/services/kv-storage').memoryStorage() }));
const DAY = '2026-12-27';
const set = { on: true, season: null, apps: { ig: 'Instagram', yt: 'YouTube' }, limits: { ig: 30 } };

it('there is none until someone sets one, and only for chosen apps while it’s on', () => {
  expect(planFrom(DEFAULTS).limits).toEqual({});
  expect(planFrom({ ...DEFAULTS, ...set, limits: { ig: 30, yt: 0, gone: 15 } }).limits).toEqual({ ig: 1_800_000 });
  expect(limitsOf({ ...set, on: false }, DAY)).toEqual({});
});

it('less time is at once, more time waits', () => {
  expect(loosens(set, { ...set, limits: { ig: 15 } }, DAY)).toBe(false);
  expect(loosens(set, { ...set, limits: { ig: 30, yt: 60 } }, DAY)).toBe(false);
  expect(loosens(set, { ...set, limits: { ig: 45 } }, DAY)).toBe(true);
  expect(loosens(set, { ...set, limits: { ig: 0 } }, DAY)).toBe(true);
  expect(loosens(set, { ...set, apps: { yt: 'YouTube' } }, DAY)).toBe(true);
  expect(loosens(set, { ...set, on: false }, DAY)).toBe(true);
  // A season to come leaves today without them
  expect(loosens(set, { ...set, season: { kind: 'RAMADAN', from: '2027-02-08', until: '2027-03-09' } }, DAY)).toBe(true);
  // While it's off nothing is limited, so nothing waits
  expect(loosens({ ...set, on: false }, { ...set, on: false, limits: {} }, DAY)).toBe(false);
});
