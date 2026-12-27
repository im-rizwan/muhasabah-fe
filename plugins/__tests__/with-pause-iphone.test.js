const fs = require('fs');
const path = require('path');
const { groupOf, PARTS } = require('../with-pause-iphone');

const root = path.join(__dirname, '../..');
const read = (at) => fs.readFileSync(path.join(root, at), 'utf8');
const id = JSON.parse(read('app.json')).expo.ios.bundleIdentifier;

it('has the source of every part, and one name for the folder they share', () => {
  for (const { name, source } of PARTS) expect(fs.existsSync(path.join(root, 'modules/pause/ios/Extensions', name, source))).toBe(true);
  expect(read('modules/pause/ios/Shared/PauseShelf.swift')).toContain(`"${groupOf(id)}"`);
});

it('asks Apple for exactly what the list for Rizwan names', () => {
  const list = read('docs/PAUSE_APPLE.md');
  for (const name of [id, ...PARTS.map((p) => `${id}.${p.id}`), groupOf(id)]) expect(list).toContain(`\`${name}\``);
});

it('sends nothing from an iPhone either', () => {
  const swift = fs.readdirSync(path.join(root, 'modules/pause/ios'), { recursive: true }).map(String).filter((f) => f.endsWith('.swift'));
  expect(swift.length).toBeGreaterThan(8);
  for (const file of swift) expect(read(`modules/pause/ios/${file}`)).not.toMatch(/URLSession|NWConnection|import Network|WKWebView/);
});
