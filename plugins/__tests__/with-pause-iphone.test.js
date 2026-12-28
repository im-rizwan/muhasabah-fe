/* global __dirname, it, expect */
const fs = require('fs');
const path = require('path');
const withPause = require('../with-pause-iphone');
const { groupOf, PARTS, ACTION } = withPause;

const root = path.join(__dirname, '../..');
const read = (at) => fs.readFileSync(path.join(root, at), 'utf8');
const id = JSON.parse(read('app.json')).expo.ios.bundleIdentifier;
const swift = () => fs.readdirSync(path.join(root, 'modules/pause/ios'), { recursive: true }).map(String).filter((f) => f.endsWith('.swift'));

it('with Screen Time off, asks for no entitlement and adds no extension', () => {
  const mods = (options) => Object.keys(withPause({ name: 'M', slug: 'm', ios: { bundleIdentifier: id } }, options).mods.ios).sort();
  expect(mods()).toEqual(['dangerous', 'podfileProperties', 'xcodeproj']);
  expect(mods({ screenTime: true })).toContain('entitlements');
});

it('keeps Apple’s Screen Time in files that a build without it leaves out', () => {
  const spec = read('modules/pause/ios/MuhasabahPause.podspec');
  expect(spec).toContain("s.source_files = ['*.swift', 'Shortcut/*.swift', 'Shared/PauseRules.swift'] + (screen_time ?");
  for (const file of swift().filter((f) => /^[^/]+$|^Shortcut\/|^App\/|PauseRules/.test(f))) {
    const always = read(`modules/pause/ios/${file}`).replace(/#if PAUSE_SCREEN_TIME[\s\S]*?(#else|#endif)/g, '');
    expect(always).not.toMatch(/FamilyControls|ManagedSettings|DeviceActivity|AuthorizationCenter|SecurityApplicationGroup/);
  }
});

it('knows an address for every app the action offers', () => {
  const [, names] = /case (instagram[^\n]+)/.exec(read(`modules/pause/ios/App/${ACTION}`));
  const known = [...read('modules/pause/ios/Shortcut/PauseByShortcut.swift').matchAll(/"(\w+)": \("/g)].map((m) => m[1]);
  expect(names.split(', ').filter((n) => n !== 'other')).toEqual(known);
});

it('has the source of every part, and one name for the folder they share', () => {
  for (const { name, source } of PARTS) expect(fs.existsSync(path.join(root, 'modules/pause/ios/Extensions', name, source))).toBe(true);
  expect(read('modules/pause/ios/Shared/PauseShelf.swift')).toContain(`"${groupOf(id)}"`);
});

it('asks Apple for exactly what the list for Rizwan names', () => {
  const list = read('docs/PAUSE_APPLE.md');
  for (const name of [id, ...PARTS.map((p) => `${id}.${p.id}`), groupOf(id)]) expect(list).toContain(`\`${name}\``);
});

it('sends nothing from an iPhone either', () => {
  expect(swift().length).toBeGreaterThan(8);
  for (const file of swift()) expect(read(`modules/pause/ios/${file}`)).not.toMatch(/URLSession|NWConnection|import Network|WKWebView/);
});
