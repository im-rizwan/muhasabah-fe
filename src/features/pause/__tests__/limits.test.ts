import { limitsOf, loosens } from '../limits';
import { planFrom } from '../plan';
import { DEFAULTS } from '../settings';

jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => jest.requireActual('@/services/kv-storage').memoryStorage() }));
const set = { on: true, apps: { ig: 'Instagram', yt: 'YouTube' }, limits: { ig: 30 } };

it('there is none until someone sets one, and only for chosen apps while it’s on', () => {
  expect(planFrom(DEFAULTS).limits).toEqual({});
  expect(planFrom({ ...DEFAULTS, ...set, limits: { ig: 30, yt: 0, gone: 15 } }).limits).toEqual({ ig: 1_800_000 });
  expect(limitsOf({ ...set, on: false })).toEqual({});
});

it('less time is at once, more time waits', () => {
  expect(loosens(set, { ...set, limits: { ig: 15 } })).toBe(false);
  expect(loosens(set, { ...set, limits: { ig: 30, yt: 60 } })).toBe(false);
  expect(loosens(set, { ...set, limits: { ig: 45 } })).toBe(true);
  expect(loosens(set, { ...set, limits: { ig: 0 } })).toBe(true);
  expect(loosens(set, { ...set, apps: { yt: 'YouTube' } })).toBe(true);
  expect(loosens(set, { ...set, on: false })).toBe(true);
  // While it's off nothing is limited, so nothing waits
  expect(loosens({ ...set, on: false }, { ...set, on: false, limits: {} })).toBe(false);
});
