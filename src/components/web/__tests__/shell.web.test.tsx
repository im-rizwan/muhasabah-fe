import '@/smoke/__testutils__/web-mocks';
import { fireEvent, screen, within } from '@testing-library/react';
import { openWeb, pathname, resizeTo, settle, setUp, tearDownWeb, WIDTHS } from '@/smoke/__testutils__/web';

/**
 * The web frame: the side menu from bp-expanded, a slim rail of the same rows
 * from bp-medium, the app's bottom bar on phones, the active destination on
 * nested pages, and the skip link.
 */
afterEach(tearDownWeb);

const nav = () => screen.queryByRole('navigation', { name: 'Main' });
const link = (name: string) => within(nav()!).getByRole('link', { name });

describe('side menu (medium and wider)', () => {
  it.each([WIDTHS.tablet, WIDTHS.laptop, WIDTHS.desktop, WIDTHS.wide])('shows the five destinations at %ipx', async (width) => {
    await setUp();
    await openWeb('/today', width);
    expect(nav()).not.toBeNull();
    for (const name of ['Today', 'Plan', 'Worship', 'Growth', 'Rhythm', 'Find', 'Settings']) expect(link(name)).toBeTruthy();
    expect(link('Today').getAttribute('aria-current')).toBe('page');
    expect(link('Worship').getAttribute('aria-current')).toBeNull();
  });

  it.each([
    ['/settings/lists', 'Settings'],
    ['/account', 'Settings'],
    ['/prayer-times', 'Settings'],
    ['/quran/surah', 'Worship'],
    ['/plan/tasks', 'Plan'],
    ['/growth/skill/sk-1', 'Growth'],
  ])('keeps the right destination marked on %s, as part of it rather than the page itself', async (url, name) => {
    await setUp();
    await openWeb(url, WIDTHS.desktop);
    expect(link(name).getAttribute('aria-current')).toBe('true');
  });

  it('links are real links to each destination', async () => {
    await setUp();
    await openWeb('/today', WIDTHS.desktop);
    expect(link('Rhythm').getAttribute('href')).toBe('/rhythm');
    expect(link('Settings').getAttribute('href')).toBe('/settings');
    fireEvent.click(link('Growth'));
    await settle();
    expect(pathname()).toBe('/growth');
    expect(link('Growth').getAttribute('aria-current')).toBe('page');
  });

  it('shows how saving stands at the foot', async () => {
    await setUp();
    await openWeb('/today', WIDTHS.desktop);
    expect(screen.getByTestId('side-nav-sync').textContent).toBe('Everything synced');
  });
});

describe('phone width', () => {
  const tab = (name: string) => within(nav()!).getByRole('button', { name });

  it('has the app’s bottom bar, with the current tab marked, and no side menu', async () => {
    await setUp();
    await openWeb('/today', WIDTHS.phone);
    for (const name of ['Today', 'Plan', 'Worship', 'Rhythm']) expect(tab(name)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Quick' })).toBeTruthy();
    expect(within(nav()!).queryByRole('link')).toBeNull();
    expect(tab('Today').getAttribute('aria-current')).toBe('page');
    fireEvent.click(tab('Rhythm'));
    await settle();
    expect(pathname()).toBe('/rhythm');
    expect(tab('Rhythm').getAttribute('aria-current')).toBe('page');
  });

  it('reaches Settings from the profile button, and leaves the bar behind on its pages', async () => {
    await setUp();
    await openWeb('/settings/lists', WIDTHS.phone);
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Back to Settings' })).toBeTruthy();
  });

  it('gives way to the side menu when the window grows', async () => {
    await setUp();
    await openWeb('/today', WIDTHS.phone);
    await resizeTo(WIDTHS.laptop);
    await settle(120);
    expect(link('Settings')).toBeTruthy();
    expect(within(nav()!).queryByRole('button')).toBeNull();
  });
});

describe('page frame', () => {
  it('puts the page in a main landmark with a skip link before everything', async () => {
    await setUp();
    await openWeb('/worship', WIDTHS.desktop);
    const main = screen.getByRole('main');
    expect(main.getAttribute('id')).toBe('main-content');
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    fireEvent.click(skip);
    expect(document.activeElement).toBe(main);
  });

  it('shows no frame when signed out', async () => {
    await setUp({ account: 'signedOut' });
    await openWeb('/sign-in', WIDTHS.desktop);
    expect(nav()).toBeNull();
  });
});
