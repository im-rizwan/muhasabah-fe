import '../__testutils__/mocks';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { SYSTEM_SHEET_CLOSE_FALLBACK_MS } from '@/components/ui/SystemSheet';
import { openApp, pathname, press, settle, setUp, tearDown, useSmokeClock } from '../__testutils__/app';
import { guardConsole } from '../__testutils__/guard';
import { SMOKE_TEST_TIMEOUT_MS } from '../__testutils__/walk';

/**
 * The real app with Apple's own tab bar and sheet switched on, as on an iPhone
 * with iOS 26+ (design system: Platforms → iOS → Liquid Glass), and off, as on
 * Android, iPad and older iPhones, where nothing changes.
 */
const mockGlass = { on: true };
jest.mock('@/theme/system-glass', () => ({
  ...jest.requireActual('@/theme/system-glass'),
  usesSystemGlass: () => mockGlass.on,
}));

beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});
guardConsole();

type Host = { type: string; props: Record<string, unknown>; children?: (Host | string)[] };

/** Host views of a type (or matching a test), in order. */
function hosts(type: string | ((n: Host) => boolean)): Host[] {
  const found: Host[] = [];
  const match = typeof type === 'string' ? (n: Host) => n.type === type : type;
  const walk = (n: Host | string | null | undefined) => {
    if (!n || typeof n === 'string') return;
    if (match(n)) found.push(n);
    n.children?.forEach(walk);
  };
  walk(screen.container as unknown as Host);
  return found;
}

/** Whether anything was drawn in it: an unopened tab holds only empty wrappers. */
const hasWords = (n: Host | string): boolean => typeof n === 'string' || !!n.children?.some(hasWords);

/** The app's own floating capsule (TabBar), found by its role (tabbar on iOS, which jest runs as). */
function capsules(): Host[] {
  return hosts((n) => n.props.accessibilityRole === 'tabbar');
}

type Asked = { selectedScreenKey: string; baseProvenance: number };
const asked = () => hosts('RNSTabsHostIOS')[0]?.props.navStateRequest as Asked;
/** Which of the five the system bar was told to show. */
const openTab = () => hosts('RNSTabsScreenIOS').findIndex((t) => t.props.screenKey === asked().selectedScreenKey);
/** What iOS reports when a finger lands on a tab. */
const pressTab = (index: number) =>
  act(async () =>
    fireEvent(hosts('RNSTabsHostIOS')[0] as never, 'tabSelected', {
      nativeEvent: { selectedScreenKey: hosts('RNSTabsScreenIOS')[index]?.props.screenKey, provenance: asked().baseProvenance + 1, isRepeated: false, hasTriggeredSpecialEffect: false, actionOrigin: 'user' },
    })
  );

const TODAY_TITLE = 'Good afternoon, Aisha';

/** Opens the app and waits until the bar has been laid out again with its icons in (SystemTabs), so no test ends in between. */
async function openOnGlass(path: string) {
  await openApp(path);
  await waitFor(() => expect(hosts('RNSTabsHostIOS').every((bar) => bar.props.tabBarTintColor === '#2c5d5b')).toBe(true), { timeout: 5000 });
}

describe("iPhone on iOS 26: Apple's tab bar and sheet", () => {
  beforeEach(() => {
    mockGlass.on = true;
  });

  it('shows the same four tabs and Quick, in order, with the line icons as template images and the accent tint, and Quick apart in its own circle', async () => {
    await setUp();
    await openOnGlass('/today');
    await waitFor(() => expect(screen.getByText(TODAY_TITLE)).toBeTruthy());
    const [bar] = hosts('RNSTabsHostIOS');
    expect(bar).toBeDefined();
    expect(bar?.props).toMatchObject({ tabBarMinimizeBehavior: 'never', tabBarTintColor: '#2c5d5b' });
    const tabs = hosts('RNSTabsScreenIOS');
    // TabScreen pads for the status bar itself: iOS must not add it a second time
    expect(tabs.every((t) => t.props.overrideScrollViewContentInsetAdjustmentBehavior === false)).toBe(true);
    expect(tabs.map((t) => t.props.title)).toEqual(['Today', 'Plan', 'Worship', 'Rhythm', 'Quick']);
    // iOS never opens Quick itself, it only says that it was pressed
    expect(tabs.map((t) => !!t.props.preventNativeSelection)).toEqual([false, false, false, false, true]);
    expect(tabs.map((t) => t.props.iconType)).toEqual(['template', 'template', 'template', 'template', 'image']);
    expect(tabs.map((t) => t.props.systemItem ?? 'none')).toEqual(['none', 'none', 'none', 'none', 'search']);
    // iOS would call it Search
    expect(tabs[4]?.props.tabBarItemAccessibilityLabel).toBe('Quick');
    expect(tabs.map((t) => String((t.props.iconImageSource as { testUri?: string })?.testUri))).toEqual([
      expect.stringContaining('tab-icons/today.png'),
      expect.stringContaining('tab-icons/tasks.png'),
      expect.stringContaining('tab-icons/salah.png'),
      expect.stringContaining('tab-icons/rhythm.png'),
      expect.stringContaining('tab-icons/quick-round-light.png'),
    ]);
    expect(openTab()).toBe(0);
    // The capsule isn't drawn
    expect(capsules()).toHaveLength(0);
  }, SMOKE_TEST_TIMEOUT_MS);

  it('loads a tab only once it is first opened, as the capsule does', async () => {
    await setUp();
    await openOnGlass('/today');
    await waitFor(() => expect(screen.getByText(TODAY_TITLE)).toBeTruthy());
    // The system bar holds every tab, but only Today has drawn anything
    expect(hosts('RNSTabsScreenIOS').map(hasWords)).toEqual([true, false, false, false, false]);
    expect(screen.queryByRole('header', { name: 'Worship' })).toBeNull();
    await pressTab(2);
    await waitFor(() => expect(screen.getByRole('header', { name: 'Worship' })).toBeTruthy());
    // Today stays as it was
    expect(screen.getByText(TODAY_TITLE)).toBeTruthy();
  }, SMOKE_TEST_TIMEOUT_MS);

  it('switches tabs when the system bar reports a press', async () => {
    await setUp();
    await openOnGlass('/today');
    await waitFor(() => expect(screen.getByText(TODAY_TITLE)).toBeTruthy());
    await pressTab(2);
    await waitFor(() => expect(pathname()).toBe('/worship'));
    await waitFor(() => expect(openTab()).toBe(2));
  }, SMOKE_TEST_TIMEOUT_MS);

  it('opens Quick over the page when the bar says its item was pressed, and stays on the tab', async () => {
    await setUp();
    await openOnGlass('/plan');
    await waitFor(() => expect(screen.getByRole('header', { name: 'Plan' })).toBeTruthy());
    const quick = hosts('RNSTabsScreenIOS')[4]?.props.screenKey;
    await act(async () =>
      fireEvent(hosts('RNSTabsHostIOS')[0] as never, 'tabSelectionPrevented', { nativeEvent: { selectedScreenKey: asked().selectedScreenKey, preventedScreenKey: quick, provenance: asked().baseProvenance } })
    );
    expect(await screen.findByRole('header', { name: 'Quick' })).toBeTruthy();
    expect(openTab()).toBe(1);
    expect(pathname()).toBe('/plan');
    await act(async () => fireEvent(screen.getByTestId('system-sheet-stack'), 'finishTransitioning', { nativeEvent: {} }));
    await press(within(screen.getByTestId('system-sheet')).getByRole('button', { name: 'Qibla' }));
    await act(async () => fireEvent(screen.getByTestId('system-sheet-stack'), 'finishTransitioning', { nativeEvent: {} }));
    await settle();
    await waitFor(() => expect(pathname()).toBe('/qibla'));
  }, SMOKE_TEST_TIMEOUT_MS);

  it.each([
    ['/plan?section=goals', 1],
    ['/worship', 2],
    ['/rhythm', 3],
  ])('opens a deep link to %s on its own tab', async (href, index) => {
    await setUp();
    await openOnGlass(href);
    await waitFor(() => expect(pathname()).toBe(href.split('?')[0]));
    expect(openTab()).toBe(index);
  }, SMOKE_TEST_TIMEOUT_MS);

  it("opens a sheet as Apple's sheet, and its flow carries on once the sheet has gone", async () => {
    await setUp();
    await openOnGlass('/today');
    await waitFor(() => expect(screen.getByText(TODAY_TITLE)).toBeTruthy());
    await press(screen.getByRole('button', { name: /^Log something/ }));
    const sheet = await screen.findByTestId('system-sheet-screen');
    // The opening animation ends
    await act(async () => fireEvent(screen.getByTestId('system-sheet-stack'), 'finishTransitioning', { nativeEvent: {} }));
    expect(sheet.props).toMatchObject({ stackPresentation: 'formSheet', sheetGrabberVisible: true, gestureEnabled: true });
    expect(screen.getByRole('header', { name: 'Log something' })).toBeTruthy();
    // Choosing a row closes the sheet; Today opens the form once the sheet has gone (onClosed)
    await press(within(screen.getByTestId('system-sheet')).getByText('Fitrah'));
    expect(screen.queryByTestId('system-sheet-screen')).toBeNull();
    await act(async () => fireEvent(screen.getByTestId('system-sheet-stack'), 'finishTransitioning', { nativeEvent: {} }));
    await settle();
    expect(pathname()).not.toBe('/today');
    // The sheet Today opened is gone; Growth opens the Fitrah log in one of its own
    expect(screen.queryByRole('header', { name: 'Log something' })).toBeNull();
    expect(screen.getByRole('header', { name: 'Fitrah' })).toBeTruthy();
  }, SMOKE_TEST_TIMEOUT_MS);

  it('carries on even if the system never reports the end of the dismissal', async () => {
    await setUp();
    await openOnGlass('/today');
    await waitFor(() => expect(screen.getByText(TODAY_TITLE)).toBeTruthy());
    await press(screen.getByRole('button', { name: /^Log something/ }));
    await screen.findByTestId('system-sheet-screen');
    await press(within(screen.getByTestId('system-sheet')).getByText('Fitrah'));
    expect(pathname()).toBe('/today');
    // No end-of-transition event: the fallback lets the flow go on
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, SYSTEM_SHEET_CLOSE_FALLBACK_MS + 50));
    });
    await settle();
    expect(pathname()).not.toBe('/today');
  }, SMOKE_TEST_TIMEOUT_MS);
});

describe('Android, iPad and older iPhones: unchanged', () => {
  beforeEach(() => {
    mockGlass.on = false;
  });

  it('draws the floating capsule and no system tab bar', async () => {
    await setUp();
    await openApp('/today');
    await waitFor(() => expect(screen.getByText(TODAY_TITLE)).toBeTruthy());
    expect(hosts('RNSTabsHostIOS')).toHaveLength(0);
    const [capsule] = capsules();
    expect(capsules()).toHaveLength(1);
    for (const name of ['Today', 'Plan', 'Worship', 'Rhythm']) expect(within(capsule as never).getByText(name)).toBeTruthy();
    expect(within(capsule as never).queryByText('Growth')).toBeNull();
    expect(screen.getByRole('button', { name: 'Quick' })).toBeTruthy();
  }, SMOKE_TEST_TIMEOUT_MS);

  it("opens the app's own sheet, not the system one", async () => {
    await setUp();
    await openApp('/today');
    await waitFor(() => expect(screen.getByText(TODAY_TITLE)).toBeTruthy());
    await press(screen.getByRole('button', { name: /^Log something/ }));
    await waitFor(() => expect(screen.getByRole('header', { name: 'Log something' })).toBeTruthy());
    expect(screen.queryByTestId('system-sheet-screen')).toBeNull();
    expect(hosts((n) => /Modal/.test(n.type)).length).toBeGreaterThan(0);
  }, SMOKE_TEST_TIMEOUT_MS);
});
