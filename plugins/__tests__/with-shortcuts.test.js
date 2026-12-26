/* global __dirname, it, expect */
const path = require('path');
const { SHORTCUTS, androidFiles, addToManifest, iosItems } = require('../with-shortcuts');
const app = require('../../app.json').expo;
const { SHORTCUTS: PLACES } = require('../../src/features/quick/shortcuts');

const ROOT = path.resolve(__dirname, '../..');
const files = androidFiles(app.android.package, ROOT);

it('holds the Qibla and the places the app knows, four at most (a launcher shows no more)', () => {
  expect(SHORTCUTS.map((s) => s.id)).toEqual(['qibla', ...Object.keys(PLACES)]);
  expect(SHORTCUTS.length).toBeLessThanOrEqual(4);
});

it('Android opens each one’s address in this app and no other', () => {
  const xml = files['xml/shortcuts.xml'];
  for (const { id } of SHORTCUTS) expect(xml).toContain(`android:data="${app.scheme}://open/${id}"`);
  expect(xml.match(/android:targetPackage="com\.muhasabah\.app"/g)).toHaveLength(SHORTCUTS.length);
});

it('every name an Android file asks for is there', () => {
  const all = Object.values(files).join('\n');
  for (const [, name] of all.matchAll(/@drawable\/(\w+)/g)) expect(files).toHaveProperty([`drawable/${name}.xml`]);
  for (const [, kind, name] of all.matchAll(/@(string|color)\/(\w+)/g)) expect(files['values/shortcuts.xml']).toContain(`<${kind} name="${name}">`);
});

it('is named on the activity the launcher starts, once however often it runs', () => {
  const manifest = { manifest: { application: [{ $: {}, activity: [{ $: { 'android:name': '.MainActivity' }, 'intent-filter': [{ action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }], category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }] }] }] }] } };
  addToManifest(addToManifest(manifest));
  expect(manifest.manifest.application[0].activity[0]['meta-data']).toEqual([{ $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/shortcuts' } }]);
});

it('iPhone gets the same four, by the same names', () => {
  expect(iosItems().map((i) => i.UIApplicationShortcutItemType)).toEqual(SHORTCUTS.map((s) => s.id));
});
