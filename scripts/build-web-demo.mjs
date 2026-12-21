#!/usr/bin/env node
/**
 * Builds the fake-data test copy of the web app into dist-demo/
 * (web-build/PLAN.md, E4). The real web build is `npx expo export -p web`.
 *
 * It switches the test copy on by writing the demo hook into
 * src/web-demo/install.web.ts for the length of the build, then puts the file
 * back, so the real build never contains the fake server. It also adds the
 * phone-frame page (viewport.html) to the output.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hook = path.join(root, 'src/web-demo/install.web.ts');
const out = path.join(root, 'dist-demo');
const original = readFileSync(hook, 'utf8');

writeFileSync(hook, "// Written by scripts/build-web-demo.mjs for the test copy only\nimport { installDemo } from './demo';\n\ninstallDemo();\n");
try {
    // WEB_DEMO_DEV=1 builds React's development version, whose errors name the component (for diagnosis only)
  const dev = process.env.WEB_DEMO_DEV === '1' ? ['--dev', '--no-minify'] : [];
  execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', out, '--clear', ...dev], { cwd: root, stdio: 'inherit' });
} finally {
  writeFileSync(hook, original);
}
copyFileSync(path.join(root, 'src/web-demo/viewport.html'), path.join(out, 'viewport.html'));
console.log(`Test copy built in ${path.relative(root, out)}/`);
