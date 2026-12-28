import '@/smoke/__testutils__/web-mocks';
import { ROUTES } from '@/smoke/__testutils__/routes';
import { pageTitle } from '../page-title';

it.each([
  ['/today', 'Today · Muhasabah'],
  ['/settings/lists/foods', 'Choices when you log · Muhasabah'],
  ['/account/delete/code', 'Delete account · Muhasabah'],
  ['/prayer-times/', 'Prayer times · Muhasabah'],
  ['/', 'Muhasabah'],
  ['/nowhere', 'Muhasabah'],
])('%s is called "%s"', (path, title) => expect(pageTitle(path)).toBe(title));

it('names every page a person can open', () => {
  const unnamed = ROUTES.filter((r) => r.access !== 'start' && r.access !== 'dev' && !r.file.includes('+not-found'))
    // An old link that only sends the person on takes the name of the page it opens
    .filter((r) => !r.file.includes('/growth/tasks') && !r.file.includes('/growth/intentions'))
    .map((r) => r.url.split(/[?#]/)[0]!)
    .filter((p) => pageTitle(p) === 'Muhasabah');
  expect(unnamed).toEqual([]);
});
