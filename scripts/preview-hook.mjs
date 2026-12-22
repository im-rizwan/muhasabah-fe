#!/usr/bin/env node
/**
 * Switches the phone app's preview build on or off: `on` writes the hook that
 * installs the fake server (src/web-demo/demo-native.ts) into
 * src/web-demo/install.ts, `off` empties it again. Only the screenshot jobs
 * use it, on their own checkout; the committed file is always off.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const hook = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/web-demo/install.ts');
const on = "// Written by scripts/preview-hook.mjs for a preview build only\nimport { installNativeDemo } from './demo-native';\n\ninstallNativeDemo();\n";
const current = readFileSync(hook, 'utf8');
if (process.argv[2] === 'on') writeFileSync(hook, on);
else if (current === on) console.error('install.ts is switched on: git checkout src/web-demo/install.ts');
