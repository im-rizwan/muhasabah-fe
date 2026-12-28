import fs from 'fs';
import path from 'path';

/**
 * On the web, a browser keeps the addresses of pages, and asks the company
 * that hosts the site for them again at a reload. So none may hold an email or
 * anything a person logs. Each thing that may be in one is listed here; a new
 * one fails this test until someone has thought about it.
 */
const ALLOWED: Record<string, string> = {
  id: 'a random id',
  intention: 'a random id',
  section: 'which part of a page',
  list: 'which of the fixed lists',
  report: 'which of the fixed reports',
  period: 'how much of it: week, month',
  from: 'the first day of a report, or the page before',
  to: 'the last day of a report',
  day: 'the day a page is about',
  log: 'which form opens; not shown in the browser (quiet-address.web.ts)',
  note: 'which sentence the sign-in page opens with',
  theme: 'the preview of the design',
  place: 'which of the three shortcuts from the app’s icon',
  '#': 'a verse or words in the Quran; not shown in the browser (quiet-address.web.ts), and never sent by one',
};
const root = path.resolve(__dirname, '../..');
const files: [name: string, text: string][] = [];
const walk = (dir: string) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const at = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(at);
    else if (/\.tsx?$/.test(at) && !/__test|web-demo|generated/.test(at)) files.push([path.relative(root, at), fs.readFileSync(at, 'utf8')]);
  }
};
walk(root);

const found = (look: RegExp) => files.flatMap(([name, text]) => [...text.matchAll(look)].map((m) => [name, m[1] ?? m[0]] as const));
const keysIn = (text: string) => [...text.matchAll(/(\w+|#)'?\??\s*:/g)].map((m) => m[1]!);

it('a page reads nothing from its address that isn’t listed', () => {
  const read = found(/use(?:Local|Global)SearchParams<\{([^}]*)\}>/g);
  expect(read.length).toBeGreaterThan(10);
  expect(read.flatMap(([name, keys]) => keysIn(keys).filter((k) => !(k in ALLOWED)).map((k) => `${name}: ${k}`))).toEqual([]);
  // Every one says what it reads
  expect(found(/use(?:Local|Global)SearchParams(?!<\{)\(/g)).toEqual([]);
});

it('and none is opened with anything else in it', () => {
  const given = [...found(/params:\s*(\{[^}]*\})/g), ...found(/router\.setParams\((\{[^}]*\})/g)].filter(([name]) => !/^(api|ledger|services)\//.test(name));
  expect(given.length).toBeGreaterThan(4);
  const bad = given.flatMap(([name, keys]) => [...keysIn(keys), ...[...keys.matchAll(/[{,]\s*(\w+)\s*(?=[,}])/g)].map((m) => m[1]!)].filter((k) => !(k in ALLOWED)).map((k) => `${name}: ${k}`));
  const written = found(/['"`](?:\/|\$\{)[^'"`\s]*[?&](\w+)=/g).filter(([name, k]) => !/^(api|ledger|services)\//.test(name) && !(k in ALLOWED)).map(([name, k]) => `${name}: ${k}`);
  expect([...bad, ...written]).toEqual([]);
});
