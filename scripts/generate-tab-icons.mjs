#!/usr/bin/env node
/**
 * Renders the icons of the four tabs and of Quick (from src/components/ui/icons.generated.ts) as
 * template PNGs for Apple's native tab bar on iOS 26+ (src/components/layout/SystemTabs.tsx).
 * iOS tints template images itself, so they are drawn black on transparent at
 * 24pt (the Icon component's size), 1.5 stroke, round caps and joins, at 1x, 2x and 3x.
 *
 * The renderer is not a project dependency. Install it anywhere and point at it:
 *   npm install --prefix /tmp/resvg @resvg/resvg-js@2
 *   RESVG_MODULE=/tmp/resvg/node_modules/@resvg/resvg-js node scripts/generate-tab-icons.mjs
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const modulePath = process.env.RESVG_MODULE ?? '@resvg/resvg-js';
let Resvg;
try {
  ({ Resvg } = require(modulePath));
} catch {
  console.error(`Can't load ${modulePath}. See the comment at the top of this script.`);
  process.exit(1);
}

// Keep in step with TABS and QUICK in src/components/layout/tabs.ts (a test checks it).
export const TAB_ICONS = ['today', 'tasks', 'salah', 'rhythm', 'quick'];
const POINTS = 24;
const SCALES = [1, 2, 3];

const source = readFileSync(join(root, 'src/components/ui/icons.generated.ts'), 'utf8');
const outDir = join(root, 'assets/tab-icons');
mkdirSync(outDir, { recursive: true });

for (const name of TAB_ICONS) {
  const match = source.match(new RegExp(`"${name}": "([^"]+)"`));
  if (!match) throw new Error(`No path for icon "${name}"`);
  for (const scale of SCALES) {
    const px = POINTS * scale;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none">` +
      `<path d="${match[1]}" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const png = new Resvg(svg, { fitTo: { mode: 'width', value: px } }).render().asPng();
    const file = join(outDir, scale === 1 ? `${name}.png` : `${name}@${scale}x.png`);
    writeFileSync(file, png);
    console.log(`${file.replace(root + '/', '')} ${px}x${px}`);
  }
}
