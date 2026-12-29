import fs from 'fs';
import path from 'path';
import { cardsFor, DHIKRS, planFrom } from '../plan';
import { DEFAULTS, OFFERS } from '../settings';
import { PAUSE_VERSES } from '../verses';
import * as words from '../words';

jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => jest.requireActual('@/services/kv-storage').memoryStorage() }));
const root = path.resolve(__dirname, '../../../..');
const read = (at: string) => fs.readFileSync(path.join(root, at), 'utf8');

it('is off, chooses no app and shows the breathing circle until someone says otherwise', () => {
  expect(planFrom(DEFAULTS)).toMatchObject({ on: false, apps: {}, limits: {}, wait: 5000, again: 600_000, more: 600_000, cards: [{ kind: 'breath' }], prayers: null });
});

it('waits the same few seconds whatever is offered: worship is never what opens the app', () => {
  for (const offer of OFFERS) expect(planFrom({ ...DEFAULTS, offer, words: 'Call Nani' }).wait).toBe(5000);
  for (const times of [1, 3]) expect(cardsFor({ ...DEFAULTS, offer: 'dhikr', dhikr: { name: 'Subhanallah', times } })[0]).toMatchObject({ line: expect.stringMatching(/if you’d like to$/) });
});

it('has the words of every offer, and the circle where there would be none', () => {
  expect(DHIKRS).toHaveLength(5);
  for (const { name, arabicText } of DHIKRS) expect(cardsFor({ ...DEFAULTS, offer: 'dhikr', dhikr: { name, times: 3 } })).toEqual([{ kind: 'dhikr', title: name, arabic: arabicText, line: '3 times, if you’d like to' }]);
  expect(cardsFor({ ...DEFAULTS, offer: 'verse' })).toHaveLength(PAUSE_VERSES.length);
  expect(cardsFor({ ...DEFAULTS, offer: 'words', words: ' Call Nani ' })).toEqual([{ kind: 'words', body: 'Call Nani' }]);
  expect(cardsFor({ ...DEFAULTS, offer: 'words', words: '  ' })[0].kind).toBe('breath');
});

it('says a limit as they chose it', () => {
  expect(planFrom({ ...DEFAULTS, on: true, apps: { a: 'A', b: 'B' }, limits: { a: 30, b: 60 } })).toMatchObject({ limits: { a: 1_800_000, b: 3_600_000 }, limitTitles: { a: 'Your 30 minutes for today are over', b: 'Your 1 hour for today is over' } });
});

it('never tells anyone off', () => {
  expect(JSON.stringify(words)).not.toMatch(/wast|again\?|addict|haram|sin\b|should|must|fail|streak/i);
});

it('starts on the app’s own ground, light and dark, before the page is drawn', () => {
  const { colors } = planFrom(DEFAULTS);
  expect(read('modules/pause/android/src/main/res/values/pause.xml')).toContain(`>${colors.light.canvas}<`);
  expect(read('modules/pause/android/src/main/res/values-night/pause.xml')).toContain(`>${colors.dark.canvas}<`);
});

/** Which apps someone wants help with is told to nobody. */
it('reaches neither the server nor the entries', () => {
  const files = fs.readdirSync(path.join(root, 'src/features/pause'), { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__'));
  expect(files.length).toBeGreaterThan(8);
  for (const file of files) expect(read(`src/features/pause/${file}`)).not.toMatch(/from '@\/(api|sync|vault|ledger\/(?!reference\.json))/);
  const kotlin = 'modules/pause/android/src/main/java/com/muhasabah/pause';
  for (const file of fs.readdirSync(path.join(root, kotlin))) expect(read(`${kotlin}/${file}`)).not.toMatch(/java\.net|okhttp|HttpURL|Socket/);
});

it('can’t see what other apps show: no accessibility service, no list of every app, no reading of notifications', () => {
  const manifest = read('modules/pause/android/src/main/AndroidManifest.xml').replace(/<!--[\s\S]*?-->/g, '');
  expect([...manifest.matchAll(/<uses-permission[^>]*android:name="android\.permission\.([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_SPECIAL_USE', 'PACKAGE_USAGE_STATS', 'RECEIVE_BOOT_COMPLETED', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', 'SYSTEM_ALERT_WINDOW']);
  expect(manifest).not.toMatch(/ACCESSIBILITY|NOTIFICATION_LISTENER|QUERY_ALL_PACKAGES|MEDIA_PROJECTION/i);
});
