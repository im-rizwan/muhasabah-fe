import { quiet } from '../quiet-address';

it('the excused days and what is being logged are in no address', () => {
  for (const [asked, shown] of [
    ['/plan/excused', '/plan'],
    ['/plan/excused?from=settings', '/plan'],
    ['/worship?section=quran&log=1&day=2026-12-12', '/worship?section=quran'],
    ['/growth?log=sleep', '/growth'],
    ['/plan?section=routine', '/plan?section=routine'],
    ['/rhythm/prayer?period=month&from=2026-12-01&to=2026-12-14', '/rhythm/prayer?period=month&from=2026-12-01&to=2026-12-14'],
    ['/today#top', '/today#top'],
  ]) expect([asked, quiet(asked!)]).toEqual([asked, shown]);
});

it('whatever writes to the browser’s history goes through it', () => {
  window.history.pushState({ id: 'a' }, '', '/plan/excused');
  expect(window.location.pathname).toBe('/plan');
  expect(window.history.state).toEqual({ id: 'a' });
  window.history.replaceState({ id: 'a' }, '', '/growth?section=health&log=sleep');
  expect(window.location.href).toMatch(/\/growth\?section=health$/);
});
