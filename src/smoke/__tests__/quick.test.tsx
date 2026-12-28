import '../__testutils__/mocks';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { GROUPS } from '@/features/quick/places';
import { openQuick } from '@/features/quick/QuickSheet';
import { usesSystemGlass } from '@/theme/system-glass';
import { openApp, pathname, press, settle, setUp, tearDown, useSmokeClock } from '../__testutils__/app';
import { guardConsole } from '../__testutils__/guard';
import { unanswered } from '../__testutils__/server';
import { SMOKE_TEST_TIMEOUT_MS } from '../__testutils__/walk';

/** Quick and Find with the app's real router: two presses from any tab, and Back to where they were. */
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});
guardConsole();

const button = (name: string | RegExp) => screen.findByRole('button', { name });
async function open(on: string) {
  await setUp();
  await openApp(on);
  // Apple's own bar has no button here to press: what it says to the app is tested in glass.test.tsx
  if (usesSystemGlass()) await act(async () => openQuick());
  else await press(await button('Quick'));
  await screen.findByRole('header', { name: 'Quick' });
}

describe.each(['/today', '/plan', '/worship', '/rhythm'])('from %s', (tab) => {
  it.each([
    ['Qibla', '/qibla'],
    ['Quran', '/quran/read'],
  ])('%s is two presses away, and Back comes back', async (name, lands) => {
    await open(tab);
    await press(within(screen.getByLabelText('Right now')).getByRole('button', { name }));
    await settle();
    await waitFor(() => expect(pathname()).toBe(lands));
    expect(screen.queryByRole('header', { name: 'Quick' })).toBeNull();
    await act(async () => router.back());
    await waitFor(() => expect(pathname()).toBe(tab));
    expect(unanswered).toEqual([]);
  }, SMOKE_TEST_TIMEOUT_MS);
});

const log = GROUPS.find((g) => g.id === 'log')!.places;
it.each(log.map((p) => [p.title, String(p.href).split('?')[0]]))('logging: %s', async (name, lands) => {
  await open('/rhythm');
  await press(within(screen.getByLabelText('Log')).getByRole('button', { name: 'More' }));
  await press(within(screen.getByLabelText('Log')).getByRole('button', { name }));
  await settle();
  await waitFor(() => expect(pathname()).toBe(lands));
}, SMOKE_TEST_TIMEOUT_MS);

it('Growth is there, with the parts it had as a tab, and Back comes back', async () => {
  await open('/plan');
  await press(await button('Growth, Study, Skills, Health, My lists'));
  await settle();
  await waitFor(() => expect(pathname()).toBe('/growth'));
  for (const name of ['Study', 'Skills', 'Health', 'My lists']) expect(screen.getByRole('tab', { name })).toBeTruthy();
  await press(await button('Back'));
  await waitFor(() => expect(pathname()).toBe('/plan'));
}, SMOKE_TEST_TIMEOUT_MS);

it('Find takes their own words, and leaves no page of its own behind', async () => {
  await open('/plan');
  await press(await button('Find anything'));
  await settle();
  await waitFor(() => expect(pathname()).toBe('/find'));
  await act(async () => void fireEvent.changeText(screen.getByLabelText('What are you looking for?'), 'kaaba'));
  await press(await button(/^Qibla/));
  await waitFor(() => expect(pathname()).toBe('/qibla'));
  await act(async () => router.back());
  await waitFor(() => expect(pathname()).toBe('/plan'));
}, SMOKE_TEST_TIMEOUT_MS);

it('a return right after the last letter goes by what stands in the field', async () => {
  await setUp();
  await openApp('/find');
  await act(async () => void fireEvent(screen.getByLabelText('What are you looking for?'), 'submitEditing', { nativeEvent: { text: 'kaaba ' } }));
  await waitFor(() => expect(pathname()).toBe('/qibla'));
}, SMOKE_TEST_TIMEOUT_MS);

it('Find goes to another tab without a second set of tabs on top', async () => {
  await open('/plan');
  await press(await button('Find anything'));
  await settle();
  const field = await screen.findByLabelText('What are you looking for?');
  await act(async () => void fireEvent.changeText(field, 'stats'));
  await press(await button(/^Rhythm/));
  await waitFor(() => expect(pathname()).toBe('/rhythm'));
  // One bar of either kind
  const bars = usesSystemGlass() ? screen.container.queryAll((n) => n.type === 'RNSTabsHostIOS') : screen.getAllByRole('button', { name: 'Quick', includeHiddenElements: true });
  expect(bars).toHaveLength(1);
}, SMOKE_TEST_TIMEOUT_MS);

it('any words can be looked for in the Quran', async () => {
  await setUp();
  await openApp('/find');
  const field = await screen.findByLabelText('What are you looking for?');
  await act(async () => void fireEvent.changeText(field, 'conceal your speech'));
  expect(screen.getByText(/^Nothing here is called/)).toBeTruthy();
  await press(await button(/^Search the Quran for/));
  await waitFor(() => expect(screen.getByLabelText('Words to look for').props.value).toBe('conceal your speech'));
}, SMOKE_TEST_TIMEOUT_MS);
