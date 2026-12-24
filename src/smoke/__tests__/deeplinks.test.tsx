import '../__testutils__/mocks';
import { act, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { LIST_NAMES } from '@/api/lists';
import { PLAN_INTENTIONS } from '@/features/growth/intentions/ui/AllIntentionsScreen';
import { tasksHref } from '@/features/growth/intentions/ui/usePlan';
import { skillHref } from '@/features/growth/study/ui/SkillsSection';
import { listHref } from '@/features/lists/ui/ListScreen';
import { PROFILE_FROM_PRAYER_TIMES_HREF } from '@/features/navigation';
import { REPORT_IDS } from '@/features/rhythm/areas';
import { reportHref } from '@/features/rhythm/ui/RhythmScreen';
import { LOG_ROUTES } from '@/features/today/routes';
import { openApp, pathname, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';
import { SMOKE_TEST_TIMEOUT_MS } from '../__testutils__/walk';
import { guardConsole } from '../__testutils__/guard';
import { SMOKE_IDS, unanswered } from '../__testutils__/server';

/**
 * Every href the app builds (Today's log targets, the report links, the list
 * and skill links, the "from" variants), opened as a deep link: each lands on
 * its own screen, cleanly. And links with a param that no longer fits fall
 * back calmly instead of failing.
 */
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});
// After tearDown, so anything logged while the screen unmounts is checked too
guardConsole();

const range = { period: 'month' as const, start: '2026-12-01', through: '2026-12-14' };
const HREFS = [
  ...Object.values(LOG_ROUTES).map(String),
  ...REPORT_IDS.map((r) => String(reportHref(r, range))),
  ...LIST_NAMES.map(listHref),
  `${listHref('prayer-locations')}?from=settings`,
  tasksHref(),
  tasksHref(SMOKE_IDS.intention),
  skillHref(SMOKE_IDS.skill),
  PROFILE_FROM_PRAYER_TIMES_HREF,
  PLAN_INTENTIONS,
  '/growth?section=skills',
  '/growth?section=health&log=sleep',
  '/quran/surah?current=18',
  '/quran/read#2:255.3',
  '/quran/search#who%20created',
];

const CRASHED = 'Something went wrong on this screen';

async function visibleWords(): Promise<number> {
  const texts: string[] = [];
  const walk = (x: unknown) => {
    if (typeof x === 'string') texts.push(x);
    else (x as { children?: unknown[] } | null)?.children?.forEach(walk);
  };
  walk(screen.container);
  return texts.length;
}

describe.each([...new Set(HREFS)])('%s', (href) => {
  it('opens its own screen cleanly', async () => {
    await setUp();
    await openApp(href);
    await waitFor(() => expect(pathname()).toBe(href.split(/[?#]/)[0]));
    expect(await visibleWords()).toBeGreaterThan(0);
    expect(screen.queryByText(CRASHED)).toBeNull();
    expect(unanswered).toEqual([]);
  }, SMOKE_TEST_TIMEOUT_MS);
});

describe('a link whose param no longer fits', () => {
  it.each([
    ['/rhythm/not-a-report', '/rhythm', 'Rhythm'],
    ['/settings/lists/not-a-list', '/settings/lists', 'Your lists'],
    ['/growth/skill/removed-skill', '/growth/skill/removed-skill', 'This skill isn’t here any more'],
    ['/worship?section=not-a-section', '/worship', 'Worship'],
    ['/growth?section=not-a-section', '/growth', 'Growth'],
    ['/plan?section=not-a-section', '/plan', 'Plan'],
    // Where these lived before Plan had a tab of its own
    ['/growth?section=intentions', '/plan', 'Plan'],
    ['/growth?section=tasks&log=task', '/plan', 'Plan'],
    ['/rhythm/prayer?period=nonsense&from=x&to=y', '/rhythm/prayer', 'Prayer'],
  ])('%s falls back to %s', async (href, lands, text) => {
    await setUp();
    await openApp(href);
    await waitFor(() => expect(pathname()).toBe(lands));
    expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
    expect(screen.queryByText(CRASHED)).toBeNull();
  });

  it('an old link to Growth’s tasks leaves Growth itself as it was', async () => {
    await setUp();
    await openApp('/growth?section=tasks');
    await waitFor(() => expect(pathname()).toBe('/plan'));
    // Apple's own tab bar isn't drawn here (SMOKE_GLASS), so there the tab is chosen as it would choose it
    const tab = screen.queryByRole('button', { name: 'Growth' });
    if (tab) await press(tab);
    else await act(async () => router.navigate('/growth'));
    await waitFor(() => expect(pathname()).toBe('/growth'));
    expect(screen.getByRole('tab', { name: 'Study' })).toBeTruthy();
  });
});
