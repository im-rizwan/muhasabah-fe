/** Slide on Today in WebKit, Safari's engine, at an iPhone's size. */
import fs from 'node:fs'; import { webkit, devices } from 'playwright';
const results = []; let n = 0; fs.mkdirSync('shots', { recursive: true }); const check = (w, ok, x = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${w}${x !== '' ? ` (${x})` : ''}`); console.log(results.at(-1)); };
const b = await webkit.launch(), c = await b.newContext({ ...devices['iPhone 15'] }), errors = [];
const shot = (p, k) => { n += 1; return p.screenshot({ path: `shots/${String(n).padStart(2, '0')}-${k}.png` }); };
const open = async (q) => { const p = await c.newPage(); p.on('pageerror', (e) => errors.push(String(e))); await p.goto(`http://localhost:8123/today?reset=1&${q}`); await p.waitForSelector('[data-testid=day-slide-bar]', { timeout: 30000 }); await p.waitForTimeout(1500); return p; };
const done = (p) => p.locator('[data-testid=day-piece-done]').count(), said = (p) => p.locator('[data-testid=day-slide-bar]').getAttribute('aria-valuetext');
const drag = async (p, pts, steps = 14) => { await p.mouse.move(...pts[0]); await p.mouse.down(); for (const q of pts.slice(1)) await p.mouse.move(...q, { steps }); };
const part = async (name, f) => { try { await f(); } catch (e) { check(name, false, String(e).slice(0, 300)); } };
await part('sliding', async () => {
  const p = await open('data=rich&at=15:50&theme=light'); console.log(await p.evaluate(() => `${innerWidth} x ${innerHeight} ${navigator.userAgent}`)); await shot(p, 'today'); const r = await p.locator('[data-testid=day-slide-bar]').boundingBox(), y = r.y + 54, was = await said(p), d = await done(p);
  await drag(p, [[r.x + 30, y], [r.x + r.width * 0.8, y]]); await p.waitForTimeout(200); await shot(p, 'sliding'); await p.mouse.up(); await p.waitForTimeout(500); check('sliding names another thing', (await said(p)) !== was, `${was} to ${await said(p)}`); check('and finishes nothing', (await done(p)) === d);
  check('a finger that goes up or down first is the page’s', (await p.locator('[data-testid=day-slide-bar]').evaluate((e) => getComputedStyle(e).touchAction)) === 'pan-y');
  const o = p.locator('[data-testid=day-piece-open]').first(), q = await o.boundingBox(), x = q.x + q.width / 2; await drag(p, [[x - 30, y], [x, y], [x, y - 95]], 20); await p.waitForTimeout(150); await shot(p, 'pulled'); await p.mouse.up(); await p.waitForTimeout(900); check('pulling a piece up does it', (await done(p)) === d + 1, await said(p));
});
await part('doing', async () => { const p = await open('data=rich&at=15:50&theme=dark'), d = await done(p); await p.locator('[data-testid=day-slide-do]').tap(); await p.waitForTimeout(150); await shot(p, 'mid'); await p.waitForTimeout(1300); await shot(p, 'done'); check('one tap does it', (await done(p)) === d + 1, await said(p)); });
await part('long', async () => { const p = await open('data=long&at=15:50&theme=light'); await shot(p, 'long'); check('nothing wider than the page', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); });
check('no errors on the page', !errors.length, errors.slice(0, 3).join(' | ')); fs.writeFileSync('shots/results.txt', results.join('\n') + '\n'); await b.close(); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
