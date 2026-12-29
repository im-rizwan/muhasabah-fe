import { longTime, ruleOf, ruleWords, withRule } from '../rules';
import { DEFAULTS, fromOlder } from '../settings';

/** On Android; an iPhone has none of its own. */
const mockPhone: { native: object | null } = { native: {} };
jest.mock('../../../../modules/pause', () => ({
  get native() {
    return mockPhone.native;
  },
}));
jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => jest.requireActual('@/services/kv-storage').memoryStorage() }));

const TWO = { on: true, apps: { ig: 'Instagram', yt: 'YouTube' }, limits: { yt: 30 } };

it('has one rule for each app: it asks first, or it has a limit', () => {
  expect([ruleOf(TWO, 'ig'), ruleOf(TWO, 'yt'), ruleOf(TWO, 'maps')]).toEqual(['ask', 30, null]);
  expect(withRule(TWO, 'yt', 'YouTube', 'ask')).toEqual({ on: true, apps: TWO.apps, limits: {} });
  expect(withRule(TWO, 'maps', 'Maps', 60)).toEqual({ on: true, apps: { ...TWO.apps, maps: 'Maps' }, limits: { yt: 30, maps: 60 } });
});

it('is off once no app has a rule any more', () => {
  const one = withRule(TWO, 'yt', 'YouTube', null);
  expect(one).toEqual({ on: true, apps: { ig: 'Instagram' }, limits: {} });
  expect(withRule(one, 'ig', 'Instagram', null)).toEqual({ on: false, apps: {}, limits: {} });
});

it('remembers what was turned off, and brings none of it back with something new', () => {
  const off = { ...TWO, on: false };
  expect(ruleOf(off, 'yt')).toBeNull();
  expect(withRule(off, 'maps', 'Maps', 'ask')).toEqual({ on: true, apps: { maps: 'Maps' }, limits: {} });
});

it('says a limit in words', () => {
  expect([15, 60, 90, 120].map(longTime)).toEqual(['15 minutes', '1 hour', '1 hour 30 minutes', '2 hours']);
  expect([ruleWords('ask'), ruleWords(30)]).toEqual(['Asks you first', 'Closes after 30 minutes a day']);
});

describe('what someone chose in 1.2', () => {
  const old = { on: true, apps: { ig: 'Instagram', yt: 'YouTube', x: 'X' }, limits: { yt: 15, ig: 0 }, noPause: ['x'], offer: 'dhikr', wait: 10, night: true, season: { kind: 'RAMADAN' }, instead: true };
  it('goes on: a pause asks first, a pause with a limit is the limit, and neither is nothing', () => {
    expect(fromOlder(old)).toEqual({ ...DEFAULTS, on: true, apps: { ig: 'Instagram', yt: 'YouTube' }, limits: { yt: 15 }, offer: 'dhikr' });
  });
  it('keeps nothing that is gone', () => {
    expect(Object.keys(fromOlder(old)).sort()).toEqual(Object.keys(DEFAULTS).sort());
    expect(fromOlder({ offer: 'ask' }).offer).toBe('breath');
    expect(fromOlder({ on: true, apps: { x: 'X' }, noPause: ['x'] })).toEqual(DEFAULTS);
  });
  it('is on without an app on an iPhone, where Shortcuts knows them, and never on Android', () => {
    expect(fromOlder({ on: true }).on).toBe(false);
    mockPhone.native = null;
    expect(fromOlder({ on: true }).on).toBe(true);
    expect(fromOlder({ on: false }).on).toBe(false);
  });
});
