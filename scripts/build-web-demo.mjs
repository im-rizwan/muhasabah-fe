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

// Put the hook back even when the build is stopped (Ctrl-C), so it is never left switched on
const restore = () => writeFileSync(hook, original);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    restore();
    process.exit(130);
  });
}

writeFileSync(hook, "// Written by scripts/build-web-demo.mjs for the test copy only\nimport { installDemo } from './demo';\n\ninstallDemo();\n");
try {
    // WEB_DEMO_DEV=1 builds React's development version, whose errors name the component (for diagnosis only)
  const dev = process.env.WEB_DEMO_DEV === '1' ? ['--dev', '--no-minify'] : [];
  execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', out, '--clear', ...dev], { cwd: root, stdio: 'inherit' });
} finally {
  restore();
}
copyFileSync(path.join(root, 'src/web-demo/viewport.html'), path.join(out, 'viewport.html'));

// ?theme= and ?motion= have to answer before react-native-web reads the colour
// scheme, which it does as it loads, ahead of the app's own code (demo.ts)
const pinMedia = `<script>(function(){try{var p=new URLSearchParams(location.search);var s={};
if(p.get('reset')!=='1'){try{s=JSON.parse(sessionStorage.getItem('muhasabah.demo')||'{}')||{};}catch(e){}}
var t=p.get('theme');t=t==='light'||t==='dark'?t:s.theme;var m=p.get('motion');m=m==='reduce'?'reduce':m==='normal'?null:s.motion;
if(!t&&!m)return;var real=window.matchMedia.bind(window);window.matchMedia=function(q){var a=real(q);var v=null;
if(t&&q.indexOf('prefers-color-scheme')>=0)v=q.indexOf(t)>=0;if(m&&q.indexOf('prefers-reduced-motion')>=0)v=q.indexOf('reduce')>=0;
if(v===null)return a;var n=function(){};return{matches:v,media:q,onchange:null,addEventListener:n,removeEventListener:n,addListener:n,removeListener:n,dispatchEvent:function(){return false;}};};
if(t)document.documentElement.style.colorScheme=t;}catch(e){}})();</script>`;
const page = path.join(out, 'index.html');
writeFileSync(page, readFileSync(page, 'utf8').replace('<head>', `<head>${pinMedia}`));
console.log(`Test copy built in ${path.relative(root, out)}/`);
