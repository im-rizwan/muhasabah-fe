import fs from 'fs';
import path from 'path';
import { forgetChoices, forgetOthers, forgetPersonal, personalStorage, someoneIsHere, stillHere, whenForgotten } from '../personal';

const mockFiles = new Map<string, Map<string, string>>();
const mockBroken = new Set<string>();
/** Files that still hold the words of what was only removed from them. */
const mockTraces = new Set<string>();
jest.mock('../kv-storage', () => ({
  createKeyValueStorage: (id: string) => {
    if (mockBroken.has(id)) throw new Error('This file could not be opened');
    const map = mockFiles.get(id) ?? new Map<string, string>();
    mockFiles.set(id, map);
    return { persistent: true, getString: (k: string) => map.get(k), set: (k: string, v: string) => void map.set(k, v), remove: (k: string) => void (map.delete(k), mockTraces.add(id)), keys: () => [...map.keys()], clear: (keep: readonly string[] = []) => (mockTraces.delete(id), map.forEach((_, k) => void (keep.includes(k) || map.delete(k)))) };
  },
}));

const NAMES = ['rhythm-insights', 'worship-lists', 'worship', 'prayer-times', 'pause', 'notes', 'day', 'reminders'];
const left = () => Object.fromEntries(NAMES.map((id) => [id, [...(mockFiles.get(id)?.keys() ?? [])]]).filter(([, keys]) => keys!.length));
/** As the app writes them, for two people on one phone. */
function fill(...owners: string[]) {
  for (const id of NAMES) (mockFiles.get(id) ?? mockFiles.set(id, new Map()).get(id)!).clear();
  const put = (id: string, key: string, value: unknown) => mockFiles.get(id)!.set(key, JSON.stringify(value));
  put('rhythm-insights', 'index', owners);
  put('worship-lists', 'surahs', { owner: null, data: [] });
  for (const owner of owners) {
    put('rhythm-insights', `range-${owner}`, { owner, data: {} });
    put('worship-lists', `dhikr-${owner}`, { owner, data: [] });
    put('worship', `count-${owner}`, { owner, count: 12 });
    put('prayer-times', `times-${owner}`, { userId: owner, times: {} });
    put('pause', `settings.${owner}`, { on: true, apps: {} });
    put('day', `moved.${owner}`, { day: '2026-12-18', moves: [] });
    put('notes', `closed.${owner}`, { 'friday:2026-12-18': '2026-12-18' });
    for (const kind of ['basis', 'skipped', 'answers', 'settings']) put('reminders', `${kind}.${owner}`, {});
  }
}
beforeEach(() => {
  mockBroken.clear();
  mockTraces.clear();
  someoneIsHere();
});

it('empties every file, and leaves only how someone wants to be reminded', () => {
  fill('me', 'other');
  // As an earlier version left them
  for (const id of NAMES) mockTraces.add(id);
  forgetPersonal();
  expect(left()).toEqual({ reminders: ['settings.me', 'settings.other'] });
  expect([...mockTraces]).toEqual([]);
  forgetChoices('me');
  expect(left()).toEqual({ reminders: ['settings.other'] });
  expect([...mockTraces]).toEqual([]);
});

it('at a start with nobody signed in, takes also the words out of files that have nothing in them any more', () => {
  fill();
  for (const id of NAMES) mockTraces.add(id);
  forgetOthers(null);
  expect([...mockTraces]).toEqual([]);
});

it('takes nothing more about someone who left, until somebody’s records are open', () => {
  fill();
  const file = personalStorage('worship');
  forgetPersonal();
  file.set('late', '1');
  expect(left()).toEqual({});
  someoneIsHere();
  file.set('mine', '1');
  expect(left()).toMatchObject({ worship: ['mine'] });
});

it('says of something asked before that it isn’t theirs any more, also when they go on from nothing', () => {
  const [before, file] = [stillHere(), personalStorage('worship')];
  expect(before()).toBe(true);
  forgetPersonal({ again: true });
  expect(before()).toBe(false);
  expect(stillHere()()).toBe(true);
  file.set('new', '1');
  expect(left()).toMatchObject({ worship: ['new'] });
});

it('tells the parts of the app that hold something elsewhere, once the files are empty', () => {
  fill('me');
  const heard: number[] = [];
  whenForgotten(() => heard.push(mockFiles.get('pause')!.size));
  forgetPersonal({ again: true });
  forgetPersonal();
  expect(heard).toEqual([0, 0]);
});

it('at the start removes what others left, and what belongs to nobody', () => {
  fill('me', 'other');
  mockFiles.get('worship')!.set('nobody', JSON.stringify({ owner: null, count: 3 }));
  mockFiles.get('worship')!.set('damaged', '{');
  forgetOthers('me');
  expect(left()).toEqual({
    'rhythm-insights': ['index', 'range-me'], 'worship-lists': ['surahs', 'dhikr-me'], worship: ['count-me'], 'prayer-times': ['times-me'], pause: ['settings.me'], notes: ['closed.me'], day: ['moved.me'],
    reminders: ['basis.me', 'skipped.me', 'answers.me', 'settings.me', 'settings.other'],
  });
  forgetOthers(null);
  expect(left()).toEqual({ reminders: ['settings.me', 'settings.other'] });
});

it('a file that can’t be opened doesn’t keep the others from being emptied', () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  fill('me');
  jest.isolateModules(() => {
    mockBroken.add('rhythm-insights');
    (jest.requireActual('../personal') as typeof import('../personal')).forgetPersonal();
  });
  expect(Object.keys(left())).toEqual(['rhythm-insights', 'reminders']);
});

/** What is kept on the device and isn't in personal.ts, and why it may be. */
const MAY: Record<string, string> = {
  leaving: 'who left and couldn’t be removed: an account’s id, until the next start has done it',
  quran: 'how the reader looks (text size, translation): the same for everyone on the device',
  reference: 'the four words for a prayer’s status, the same for everyone',
  reminders: 'how someone wants to be reminded: stays for the next time, and goes with the account (forgetChoices)',
  'muhasabah.sync': 'what waits to be sent: emptied by the queue itself at every sign-out',
};
it('every file the app keeps is known here', () => {
  const root = path.resolve(__dirname, '../..');
  const found: Record<string, string[]> = { createKeyValueStorage: [], personalStorage: [] };
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const at = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(at);
      else if (/\.tsx?$/.test(at) && !/__test|kv-storage|personal\.ts/.test(at)) {
        const text = fs.readFileSync(at, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
        for (const [, how, id] of text.matchAll(/(createKeyValueStorage|personalStorage)\(([^)]*)\)/g)) found[how!]!.push(id!.replace(/'/g, ''));
        if (/createMMKV|AsyncStorage/.test(text)) found.createKeyValueStorage!.push(entry.name);
      }
    }
  };
  walk(root);
  expect([...new Set(found.createKeyValueStorage)].sort()).toEqual(Object.keys(MAY).sort());
  expect([...new Set(found.personalStorage)].sort()).toEqual([...NAMES].sort());
});
