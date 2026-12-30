import type { PauseStatus } from '../../../../modules/pause';
import { makerSteps, notedOf, troubleOf } from '../health';

jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => jest.requireActual('@/services/kv-storage').memoryStorage() }));

const NOW = 1_800_000_000_000;
const fine: PauseStatus = { use: true, over: true, running: true, background: true, restricted: false, maker: 'oneplus', missed: null, shown: 0, looked: NOW, saw: null, sawAt: 0, noted: '[]', trouble: '', turnedBack: '{}', prayed: [] };
const on = { on: true, apps: { chrome: 'Chrome' } };
const missed = (at: number, app = 'chrome') => JSON.stringify({ app, at, stopped: true });
const of = (status: Partial<PauseStatus>, settings: Parameters<typeof troubleOf>[1] = on) => troubleOf({ ...fine, ...status }, settings, NOW);

it('says nothing when all is well, or when nothing was chosen', () => {
  expect(of({})).toBeNull();
  expect(of({ over: false, running: false }, { on: false, apps: {} })).toBeNull();
});

it('names what has to be put right first', () => {
  expect(of({ over: false, running: false, background: false })).toEqual({ kind: 'over' });
  expect(of({ missed: missed(NOW - 60_000), running: false })).toEqual({ kind: 'missed', app: 'Chrome', at: NOW - 60_000 });
  expect(of({ running: false, background: false })).toEqual({ kind: 'stopped' });
  expect(of({ background: false })).toEqual({ kind: 'background' });
  expect(of({ restricted: true })).toEqual({ kind: 'background' });
});

it('goes quiet about a missed opening once our page came again, the app has no rule any more, or it is long ago', () => {
  expect(of({ missed: missed(NOW - 60_000), shown: NOW - 1000 })).toBeNull();
  expect(of({ missed: missed(NOW - 60_000, 'maps') })).toBeNull();
  expect(of({ missed: missed(NOW - 4 * 86_400_000) })).toBeNull();
});

it('knows the switches of makers who have their own', () => {
  expect(makerSteps('oneplus')?.join(' ')).toMatch(/Allow background activity.*Allow auto launch/);
  expect(makerSteps('google')).toBeNull();
});

it('says what it did, the last first', () => {
  expect(notedOf(JSON.stringify([{ at: 1, app: 'chrome', did: 'pause' }, { at: 2, app: 'chrome', did: 'refused' }]), on.apps)).toEqual([
    { at: 2, name: 'Chrome', did: 'Your phone held our page back, so we laid it over the app' },
    { at: 1, name: 'Chrome', did: 'Asked you' },
  ]);
});
