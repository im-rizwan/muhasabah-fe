import { readFileSync } from 'fs';
import path from 'path';
import { themeIds } from '@/theme';
import { QUICK, QUICK_ROUND, TABS, TAB_TEMPLATE_ICONS } from '../tabs';

const root = path.resolve(__dirname, '../../../..');

/** Width and height from a PNG's header. */
function pngSize(file: string): [number, number] {
  const buf = readFileSync(file);
  expect(buf.subarray(1, 4).toString('ascii')).toBe('PNG');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

it('has a template image for every tab icon, at 24pt in 1x, 2x and 3x', () => {
  for (const tab of [...TABS, QUICK]) {
    expect(TAB_TEMPLATE_ICONS[tab.icon]).toBeDefined();
    for (const [suffix, px] of [['', 24], ['@2x', 48], ['@3x', 72]] as const) {
      expect(pngSize(path.join(root, 'assets/tab-icons', `${tab.icon}${suffix}.png`))).toEqual([px, px]);
    }
  }
});

it('renders the same icons the generator script draws', () => {
  const script = readFileSync(path.join(root, 'scripts/generate-tab-icons.mjs'), 'utf8');
  const listed = script.match(/TAB_ICONS = \[([^\]]+)\]/)?.[1].match(/'([^']+)'/g)?.map((s) => s.slice(1, -1));
  expect(listed).toEqual([...TABS, QUICK].map((t) => t.icon));
});

it('has Quick’s round picture for every theme, at 54pt in 1x, 2x and 3x', () => {
  for (const id of themeIds) {
    expect(QUICK_ROUND[id]).toBeDefined();
    for (const [suffix, px] of [['', 54], ['@2x', 108], ['@3x', 162]] as const) expect(pngSize(path.join(root, 'assets/tab-icons', `quick-round-${id}${suffix}.png`))).toEqual([px, px]);
  }
});
