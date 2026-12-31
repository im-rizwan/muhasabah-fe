import fs from 'fs';
import path from 'path';
import { withDay } from '@/features/shared/logDay';
import { isListName, LIST_NAMES } from '@/api/lists';
import { EDIT_PROFILE_HREF, PROFILE_FROM_PRAYER_TIMES_HREF, PROFILE_HREF, CONNECTION_HREF, PAUSE_APPS_HREF, PAUSE_HREF, PAUSE_QUESTION_HREF, PAUSE_STEPS_HREF, PRIVACY_HREF, REMINDERS_HREF, SETTINGS_HREF } from '@/features/navigation';
import { PLAN_INTENTIONS } from '@/features/growth/intentions/ui/AllIntentionsScreen';
import { ALL_INTENTIONS_HREF, PLAN_TASKS, tasksHref } from '@/features/growth/intentions/ui/usePlan';
import { skillHref } from '@/features/growth/study/ui/SkillsSection';
import { listHref, SETTINGS_FALLBACK, YOUR_LISTS_HREF } from '@/features/lists/ui/ListScreen';
import { BOOKMARKS_HREF, CHOOSE_HREF, QURAN_HOME, readHref, SEARCH_HREF, searchHref } from '@/features/quran/routes';
import { OPEN_QURAN_HREF, WITHOUT_ACCOUNT } from '@/features/quran/ways';
import { OPEN_QIBLA_HREF, QIBLA_HREF } from '@/features/qibla/routes';
import { isReportId, REPORT_IDS } from '@/features/rhythm/areas';
import { dayHref, reportHref } from '@/features/rhythm/ui/RhythmScreen';
import { AHEAD_HREF } from '@/features/ahead/routes';
import { ADD_DEVICE_HREF, RECOVERY_HREF, UNLOCK_HREF, WITH_PHONE_HREF } from '@/features/key/home';
import { EXCUSED_HREF, GOALS_HREF, ROUTINE_HREF, START_HREF, versionHref } from '@/features/routine/routes';
import { FIND_HREF } from '@/features/quick/go';
import { GROUPS } from '@/features/quick/places';
import { SHORTCUTS } from '@/features/quick/shortcuts';
import { LOG_ROUTES, PAST_TILES, QUICK_TILES, PRAYER_TIMES_HREF, SEE_ROUTES } from '@/features/today/routes';
import { paramsRead, patternOf, resolvePath, ROUTES } from '../__testutils__/routes';

/**
 * Static checks on navigation, without rendering: every route file is in the
 * smoke inventory, and every place the app navigates (router.push / replace /
 * navigate / dismissTo / setParams, goBackOr, <Redirect href>, the href
 * helpers) names a route that exists, with search params that route reads.
 * A dead link or a misspelt param fails here, before anyone taps it.
 */

// The helpers live in screen modules: load them without native storage and fonts
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));

const SRC = path.resolve(__dirname, '../..');
const APP = path.join(SRC, 'app');

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return /^(__tests__|__testutils__|smoke|generated)$/.test(e.name) ? [] : walk(full);
    return /\.tsx?$/.test(e.name) && !/test-utils/.test(e.name) ? [full] : [];
  });
}

const allRouteFiles = walk(APP).map((f) => `./${path.relative(APP, f).split(path.sep).join('/')}`);
// A `.web.tsx` file is the web's version of the route beside it, not a route of its own (expo-router platform files)
const webVariants = allRouteFiles.filter((f) => /\.web\.tsx?$/.test(f));
const routeFiles = allRouteFiles.filter((f) => !webVariants.includes(f));
const screenFiles = routeFiles.filter((f) => !/\/_layout\.tsx$/.test(f));
const sources = walk(SRC).filter((f) => !f.startsWith(path.join(SRC, 'api')));

/** Checks one href: the route exists, dynamic values are valid, and every search param is one the route reads. */
function problemsWith(href: string, extraParams: string[] = []): string[] {
  const [address, hash] = href.split('#') as [string, string?];
  const [rawPath, query = ''] = address.split('?') as [string, string?];
  const pathname = rawPath.replace(/\$\{[^}]*\}/g, 'x');
  const hit = resolvePath(routeFiles, pathname);
  if (!hit) return [`${href}: no route file for ${pathname}`];
  const read = paramsRead(hit.file);
  const keys = [...new URLSearchParams(query.replace(/\$\{[^}]*\}/g, 'x')).keys(), ...(hash ? ['#'] : []), ...extraParams];
  const out: string[] = [];
  for (const key of keys) if (!read.has(key)) out.push(`${href}: ${hit.file} doesn't read the param "${key}" (it reads ${[...read].join(', ') || 'none'})`);
  if (hit.file.includes('[list]') && hit.params.list !== 'x' && !isListName(hit.params.list)) out.push(`${href}: "${hit.params.list}" is not a list`);
  if (hit.file.includes('[report]') && hit.params.report !== 'x' && !isReportId(hit.params.report)) out.push(`${href}: "${hit.params.report}" is not a report`);
  return out;
}

/** The argument text of every call `name(` in a source, balanced to its closing parenthesis. */
function callArgs(source: string, name: RegExp): { arg: string; line: number }[] {
  const out: { arg: string; line: number }[] = [];
  for (const m of source.matchAll(name)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    const start = i;
    for (; i < source.length && depth > 0; i++) {
      if (source[i] === '(') depth++;
      else if (source[i] === ')') depth--;
    }
    out.push({ arg: source.slice(start, i - 1).replace(/\s+/g, ' ').trim(), line: source.slice(0, m.index).split('\n').length });
  }
  return out;
}

/** The keys of the object literal(s) in an expression, at their top level: `{ email, from: 'x' }` gives email, from. */
function topKeys(expression: string): string[] {
  const keys = new Set<string>();
  let depth = 0;
  let expectKey = false;
  for (let i = 0; i < expression.length; i++) {
    const c = expression[i];
    if (c === "'" || c === '`' || c === '"') {
      i = expression.indexOf(c, i + 1);
      expectKey = false;
      continue;
    }
    if (c === '{' || c === '(' || c === '[') {
      depth++;
      expectKey = c === '{' && depth === 1;
    } else if (c === '}' || c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 1) expectKey = true;
    else if (/[A-Za-z_]/.test(c)) {
      const word = /^\w+/.exec(expression.slice(i))![0];
      if (depth === 1 && expectKey && /^\w+\s*[:,}]/.test(expression.slice(i))) keys.add(word);
      expectKey = false;
      i += word.length - 1;
    }
  }
  return [...keys];
}

/** Hrefs held in variables or built by helpers, by the exact argument text that uses them. */
const sampleRange = { period: 'week' as const, start: '2026-12-08', through: '2026-12-14' };
const HOMES = [UNLOCK_HREF, '/onboarding/about', '/today'];
const KNOWN: Record<string, () => string[]> = {
  // The Quran's place on Today: on from where they stopped, and the three ways beside it
  "place ? readHref(place) : '/quran/read'": () => [String(readHref({ surah: 18, verse: 10 })), '/quran/read'],
  'w.href': () => [CHOOSE_HREF, BOOKMARKS_HREF, String(LOG_ROUTES.quran)],
  PROFILE_HREF: () => [String(PROFILE_HREF)],
  AHEAD_HREF: () => [AHEAD_HREF],
  EDIT_PROFILE_HREF: () => [EDIT_PROFILE_HREF],
  CONNECTION_HREF: () => [CONNECTION_HREF],
  PRIVACY_HREF: () => [PRIVACY_HREF],
  REMINDERS_HREF: () => [REMINDERS_HREF],
  PAUSE_HREF: () => [PAUSE_HREF],
  PAUSE_APPS_HREF: () => [PAUSE_APPS_HREF],
  PAUSE_QUESTION_HREF: () => [PAUSE_QUESTION_HREF],
  PAUSE_STEPS_HREF: () => [PAUSE_STEPS_HREF],
  SETTINGS_HREF: () => [SETTINGS_HREF],
  RECOVERY_HREF: () => [RECOVERY_HREF],
  UNLOCK_HREF: () => [UNLOCK_HREF],
  ADD_DEVICE_HREF: () => [ADD_DEVICE_HREF],
  WITH_PHONE_HREF: () => [WITH_PHONE_HREF],
  // The page with a new device's QR code: back to where it was opened from
  "signedIn ? UNLOCK_HREF : '/sign-in'": () => [UNLOCK_HREF, '/sign-in'],
  DEVICES_HREF: () => ['/account/devices'],
  // Where someone begins: the gates of their key, setting up, or Today
  'homeHref()': () => HOMES,
  'homeHref(takeReturnTo())': () => HOMES,
  YOUR_LISTS_HREF: () => [YOUR_LISTS_HREF],
  PRAYER_TIMES_HREF: () => [String(PRAYER_TIMES_HREF)],
  WHERE_YOU_ARE: () => [PROFILE_FROM_PRAYER_TIMES_HREF],
  ALL_INTENTIONS_HREF: () => [ALL_INTENTIONS_HREF],
  // The preview build only: opens whatever screen it was started with
  'go as Href': () => [],
  // While Today shows a day gone by, a log is for that day
  'withDay(LOG_ROUTES[target], shown)': () => PAST_TILES.map((t) => String(withDay(LOG_ROUTES[t.id], '2026-12-12'))),
  'LOG_ROUTES[target]': () => Object.values(LOG_ROUTES).map(String),
  'withDay(LOG_ROUTES[id as LogTarget], day)': () => QUICK_TILES.map((t) => String(withDay(LOG_ROUTES[t.id], '2026-12-12'))),
  "`/plan?section=${section}${log ? `&log=${encodeURIComponent(log)}` : ''}` as Href": () => ['/plan?section=tasks&log=task'],
  'SEE_ROUTES[r.id]': () => Object.values(SEE_ROUTES).map(String),
  'tasksHref()': () => [tasksHref()],
  'tasksHref(resolve(intention.id))': () => [tasksHref('in-1')],
  'skillHref(s.id)': () => [skillHref('sk-1')],
  QIBLA_HREF: () => [QIBLA_HREF],
  CHOOSE_HREF: () => [CHOOSE_HREF],
  QURAN_HOME: () => [QURAN_HOME],
  't.href': () => [CHOOSE_HREF, BOOKMARKS_HREF, SEARCH_HREF],
  'readHref(at)': () => [readHref({ surah: 1, verse: 1 })],
  'readHref(ref)': () => [readHref({ surah: 2, verse: 255 })],
  'readHref(place)': () => [readHref({ surah: 2, verse: 255 })],
  'readHref(p.to)': () => [readHref({ surah: 2, verse: 255 })],
  'readHref(item)': () => [readHref({ surah: 2, verse: 255 })],
  'searchHref(p.words!)': () => [searchHref('refuge')],
  // The Quran's screens, for someone signed in and without an account (features/quran/ways.ts)
  OPEN_QIBLA_HREF: () => [OPEN_QIBLA_HREF],
  OPEN_QURAN_HREF: () => [OPEN_QURAN_HREF],
  'ways.home': () => [QURAN_HOME, String(WITHOUT_ACCOUNT.home)],
  'ways.choose': () => [CHOOSE_HREF, String(WITHOUT_ACCOUNT.choose)],
  'ways.out': () => [QURAN_HOME, String(WITHOUT_ACCOUNT.out)],
  'ways.read(p.to)': () => [readHref({ surah: 2, verse: 255 }), String(WITHOUT_ACCOUNT.read({ surah: 2, verse: 255 }))],
  'ways.read(item)': () => [readHref({ surah: 2, verse: 255 }), String(WITHOUT_ACCOUNT.read({ surah: 2, verse: 255 }))],
  'ways.search(p.words!)': () => [searchHref('refuge'), String(WITHOUT_ACCOUNT.search('refuge'))],
  // The Qibla's Close, from Today or from Sign in and Opening
  out: () => ['/today', '/'],
  // Quick and Find go wherever the list of places says (features/quick/places.ts)
  href: () => [FIND_HREF, '/growth', ...GROUPS.flatMap((g) => g.places.map((p) => String(p.href)))],
  FIND_HREF: () => [FIND_HREF],
  'FIND_DESTINATION.href': () => [FIND_HREF],
  ROUTINE_HREF: () => [String(ROUTINE_HREF)],
  EXCUSED_HREF: () => [String(EXCUSED_HREF)],
  '`${EXCUSED_HREF}?from=settings` as Href': () => [`${String(EXCUSED_HREF)}?from=settings`],
  'from ? SETTINGS_HREF : ROUTINE_HREF': () => [String(SETTINGS_HREF), String(ROUTINE_HREF)],
  'versionHref(clientId)': () => [String(versionHref('rv-1'))],
  'versionHref(v.id)': () => [String(versionHref('rv-1'))],
  // Today, on a day a version or excused days are on (aboutToday)
  'about.href': () => [String(EXCUSED_HREF), String(versionHref('rv-1'))],
  'listHref(c.list)': () => LIST_NAMES.map(listHref),
  '`${listHref(\'prayer-locations\')}?from=settings`': () => [`${listHref('prayer-locations')}?from=settings`],
  'reportHref(report, range)': () => REPORT_IDS.map((r) => String(reportHref(r, sampleRange))),
  'fromSettings ? SETTINGS_FALLBACK : YOUR_LISTS_HREF': () => [SETTINGS_FALLBACK, YOUR_LISTS_HREF],
  "from === 'prayer-times' ? '/prayer-times' : SETTINGS_HREF": () => ['/prayer-times', SETTINGS_HREF],
  SETTINGS_FALLBACK: () => [SETTINGS_FALLBACK],
  PLAN_INTENTIONS: () => [PLAN_INTENTIONS],
  PLAN_TASKS: () => [PLAN_TASKS],
  START_HREF: () => [String(START_HREF)],
  GOALS_HREF: () => [String(GOALS_HREF)],
  'LOG_ROUTES[id as LogTarget]': () => Object.values(LOG_ROUTES).map(String),
  'LOG_ROUTES[LOG_FOR[next.area]]': () => Object.values(LOG_ROUTES).map(String),
  'dayHref(day, today)': () => [String(dayHref('2026-12-10', '2026-12-14')), String(dayHref('2026-12-14', '2026-12-14'))],
  "reportHref('prayer', range)": () => [String(reportHref('prayer', sampleRange))],
  'reportHref(report.report, range)': () => REPORT_IDS.map((r) => String(reportHref(r, sampleRange))),
  // The report rows' links, built in features/rhythm/reports.ts (checked below as literals)
  'r.href!': () => [],
  // Opening: the page a web visitor opened before the session check (features/web/return-to.ts), else Today
  "user.isOnboarded ? (takeReturnTo() ?? '/today') : '/onboarding/about'": () => ['/today', '/onboarding/about'],
  // the kept page is always one the signed-in layout saw (return-to.ts), so it is checked there
  "res.user.isOnboarded ? (back ?? '/today') : '/onboarding/about'": () => ['/today', '/onboarding/about'],
  // Welcome's two ways out, leave('/register') and leave('/sign-in'), and a long press on the app's icon (open/[place])
  to: () => ['/register', '/sign-in', ...Object.values(SHORTCUTS)],
};

/** goBackOr's own body, in features/navigation.ts. */
const PASS_THROUGH = new Set(['fallback', 'fallback: Href']);

describe('the route inventory', () => {
  it('has a phone version beside every web version of a route (expo-router needs both)', () => {
    expect(webVariants.filter((f) => !allRouteFiles.includes(f.replace(/\.web(\.tsx?)$/, '$1')))).toEqual([]);
  });

  it('lists every route file under src/app, so the smoke walk opens each one', () => {
    const listed = new Set(ROUTES.map((r) => r.file));
    expect(screenFiles.filter((f) => !listed.has(f))).toEqual([]);
    expect([...listed].filter((f) => !screenFiles.includes(f))).toEqual([]);
  });

  it('opens each listed route at a url that resolves to that route file', () => {
    for (const r of ROUTES) {
      if (r.file.includes('+not-found')) continue;
      expect([r.url, resolvePath(routeFiles, r.url.split(/[?#]/)[0]!)?.file]).toEqual([r.url, r.file]);
    }
  });

  it('has no two route files on the same path', () => {
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const f of screenFiles) {
      const p = patternOf(f);
      if (seen.has(p)) clashes.push(`${p}: ${seen.get(p)} and ${f}`);
      seen.set(p, f);
    }
    expect(clashes).toEqual([]);
  });
});

describe('every navigation target', () => {
  const problems: string[] = [];
  const unknown: string[] = [];
  const checked: string[] = [];

  beforeAll(() => {
    for (const file of sources) {
      const source = fs.readFileSync(file, 'utf8');
      const where = (line: number) => `${path.relative(SRC, file)}:${line}`;
      const check = (href: string, line: number, extra: string[] = []) => {
        checked.push(href);
        for (const p of problemsWith(href, extra)) problems.push(`${where(line)} ${p}`);
      };
      const checkArg = (arg: string, line: number) => {
        if (PASS_THROUGH.has(arg)) return;
        // { pathname: '/x', params: { a, b: … } }
        const obj = /^\{\s*pathname(?::\s*(?:'([^']+)'|(\w+)))?\s*,\s*params:\s*(.*)\}$/.exec(arg);
        if (obj) {
          const name = obj[2] ?? 'pathname';
          const targets = obj[1] ? [obj[1]] : (source.match(new RegExp(`${name}: ((?:'[^']+'\\s*\\|?\\s*)+)`))?.[1].match(/'[^']+'/g) ?? []).map((t) => t.slice(1, -1));
          if (!targets.length) unknown.push(`${where(line)} ${arg}`);
          // params: pathname === '/a' ? { …for /a } : { …for the others }
          const paired = new RegExp(`^${name} === '([^']+)' \\? (\\{[^}]*\\}) : (\\{[^}]*\\})\\s*$`).exec(obj[3]);
          for (const t of targets) check(t, line, topKeys(paired ? (t === paired[1] ? paired[2] : paired[3]) : obj[3]));
          return;
        }
        const literal = /^'([^']+)'$/.exec(arg) ?? /^`([^`]+)`$/.exec(arg);
        if (literal && literal[1].startsWith('/')) return check(literal[1], line);
        const ternary = /^[\w.!]+ \? '([^']+)' : '([^']+)'$/.exec(arg);
        if (ternary) return [ternary[1], ternary[2]].forEach((t) => check(t, line));
        // A constant of this file: const NAME = '/…'
        const local = /^[A-Z_]+$/.test(arg) ? new RegExp(`const ${arg}(?::[^=]+)? = '([^']+)'`).exec(source) : null;
        if (local) return check(local[1], line);
        const known = KNOWN[arg];
        if (known) return known().forEach((t) => check(t, line));
        unknown.push(`${where(line)} ${arg}`);
      };

      for (const { arg, line } of callArgs(source, /\brouter\.(?:push|replace|navigate|dismissTo)\(/g)) checkArg(arg, line);
      for (const { arg, line } of callArgs(source, /\bgoBackOr\(/g)) checkArg(arg, line);
      for (const m of source.matchAll(/<Redirect href=(?:"([^"]+)"|\{'([^']+)'\})/g)) check(m[1] ?? m[2], source.slice(0, m.index).split('\n').length);
      // Links kept as data (report rows, href constants): any '/…' path literal given as an href
      for (const m of source.matchAll(/\bhref(?:\??:\s*[\w<>]*)?\s*[:=]\s*(?:'([^']+)'|`([^`]+)`)/g)) {
        const href = m[1] ?? m[2];
        if (href.startsWith('/')) check(href, source.slice(0, m.index).split('\n').length);
      }
      // router.setParams({ … }): every key must be a param of the route that renders it
      for (const { arg, line } of callArgs(source, /\brouter\.setParams\(/g)) {
        const keys = topKeys(arg);
        const owners = routeFiles.filter((f) => {
          const routeSource = fs.readFileSync(path.join(APP, f), 'utf8');
          const rel = path.relative(SRC, file).replace(/\.tsx?$/, '');
          return file === path.join(APP, f) || routeSource.includes(`@/${rel}'`) || routeSource.includes(`@/${rel.replace(/\/[^/]+$/, '')}'`);
        });
        if (!owners.length) unknown.push(`${where(line)} setParams with no route that renders it`);
        for (const owner of owners) {
          const read = paramsRead(owner);
          for (const k of keys) if (!read.has(k)) problems.push(`${where(line)} setParams "${k}": ${owner} doesn't read it`);
        }
      }
    }
  });

  it('names a route that exists, with params it reads', () => {
    expect(problems).toEqual([]);
  });

  it('is either a literal the check can read or a helper listed in KNOWN', () => {
    expect(unknown).toEqual([]);
  });

  it('covers the app’s navigation (a sanity check that the scan found the calls)', () => {
    expect(checked.length).toBeGreaterThan(60);
  });

  it('resolves every href helper for every value it takes', () => {
    const all = [
      ...Object.values(LOG_ROUTES).map(String),
      ...Object.values(SEE_ROUTES).map(String),
      ...LIST_NAMES.map(listHref),
      ...REPORT_IDS.map((r) => String(reportHref(r, sampleRange))),
      tasksHref(),
      tasksHref('in-1'),
      skillHref('sk-1'),
      PROFILE_FROM_PRAYER_TIMES_HREF,
    ];
    expect(all.flatMap((h) => problemsWith(h))).toEqual([]);
  });

  it('catches a dead link and a param the route never reads (the check itself works)', () => {
    expect(problemsWith('/settings/nowhere')).toHaveLength(1);
    expect(problemsWith('/plan/tasks?intentions=1')).toHaveLength(1);
    expect(problemsWith('/settings/lists/not-a-list')).toHaveLength(1);
    expect(problemsWith('/rhythm/sleep?period=week')).toHaveLength(1);
    expect(problemsWith('/plan/tasks?intention=1')).toEqual([]);
  });
});

describe('release configuration', () => {
  it('turns off expo-router’s developer sitemap (/_sitemap) in builds', () => {
    const appJson = JSON.parse(fs.readFileSync(path.resolve(SRC, '../app.json'), 'utf8'));
    expect(appJson.expo.extra.router.sitemap).toBe(false);
  });

  it('has a calm not-found screen and error boundaries in the root and signed-in layouts', () => {
    expect(routeFiles).toContain('./+not-found.tsx');
    expect(fs.readFileSync(path.join(APP, '_layout.tsx'), 'utf8')).toMatch(/export \{ RootErrorBoundary as ErrorBoundary \}/);
    expect(fs.readFileSync(path.join(APP, '(app)/_layout.tsx'), 'utf8')).toMatch(/export \{ SignedInErrorBoundary as ErrorBoundary \}/);
  });

  it('leaves no console.log, console.info, console.debug or LogBox in app code', () => {
    const found = sources.flatMap((f) =>
      fs
        .readFileSync(f, 'utf8')
        .split('\n')
        .map((line, i) => ({ line, i }))
        .filter(({ line }) => /\bconsole\.(log|info|debug)\(|\bLogBox\b/.test(line) && !/^\s*(\*|\/\/)/.test(line))
        .map(({ i }) => `${path.relative(SRC, f)}:${i + 1}`)
    );
    expect(found).toEqual([]);
  });

  it('only warns from app code in development (every console.warn sits behind __DEV__)', () => {
    const found = sources.flatMap((f) => {
      const lines = fs.readFileSync(f, 'utf8').split('\n');
      return lines
        .map((line, i) => ({ line, i }))
        .filter(({ line, i }) => /\bconsole\.warn\(/.test(line) && !lines.slice(Math.max(0, i - 3), i + 1).some((l) => /__DEV__/.test(l)))
        .map(({ i }) => `${path.relative(SRC, f)}:${i + 1}`);
    });
    expect(found).toEqual([]);
  });
});
