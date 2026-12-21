import '@/smoke/__testutils__/web-mocks';
import { fireEvent, screen, within } from '@testing-library/react';
import { openWeb, pathname, resizeTo, settle, setUp, tearDownWeb, WIDTHS } from '@/smoke/__testutils__/web';

/**
 * The web frame (web-build/PLAN.md, A1): the side menu from bp-medium, the
 * top bar and drawer below it, the active destination on nested pages, the
 * skip link, and keyboard use of the drawer.
 */
afterEach(tearDownWeb);

const nav = () => screen.queryByRole('navigation', { name: 'Main' });
const link = (name: string) => within(nav()!).getByRole('link', { name });

describe('side menu (medium and wider)', () => {
  it.each([WIDTHS.tablet, WIDTHS.laptop, WIDTHS.desktop, WIDTHS.wide])('shows the five destinations at %ipx, with no menu button', async (width) => {
    await setUp();
    await openWeb('/today', width);
    expect(nav()).not.toBeNull();
    for (const name of ['Today', 'Worship', 'Growth', 'Rhythm', 'Settings']) expect(link(name)).toBeTruthy();
    expect(screen.queryByTestId('web-menu-button')).toBeNull();
    expect(link('Today').getAttribute('aria-current')).toBe('page');
    expect(link('Worship').getAttribute('aria-current')).toBeNull();
  });

  it.each([
    ['/settings/lists', 'Settings'],
    ['/account', 'Settings'],
    ['/prayer-times', 'Settings'],
    ['/quran/surah', 'Worship'],
    ['/growth/tasks', 'Growth'],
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

describe('top bar and drawer (phone width)', () => {
  it('shows a menu button instead of the side menu', async () => {
    await setUp();
    await openWeb('/today', WIDTHS.phone);
    expect(nav()).toBeNull();
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeTruthy();
  });

  it('opens the destinations in a dialog, closes on Escape and gives focus back', async () => {
    await setUp();
    await openWeb('/today', WIDTHS.phone);
    const menu = screen.getByRole('button', { name: 'Open menu' });
    menu.focus();
    fireEvent.click(menu);
    await settle();
    const dialog = screen.getByRole('dialog', { name: 'Menu' });
    expect(within(dialog).getByRole('link', { name: 'Worship' })).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(document, { key: 'Escape' });
    await settle(120);
    await settle(120);
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull();
    expect(document.activeElement).toBe(menu);
    expect(document.body.style.overflow).toBe('');
  });

  it('keeps Tab inside the open drawer', async () => {
    await setUp();
    await openWeb('/today', WIDTHS.phone);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    await settle();
    const dialog = screen.getByRole('dialog', { name: 'Menu' });
    const close = within(dialog).getAllByRole('button', { name: 'Close menu' }).at(-1)!;
    const settings = within(dialog).getByRole('link', { name: 'Settings' });
    settings.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    close.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('closes when a destination is chosen, on the new page', async () => {
    await setUp();
    await openWeb('/today', WIDTHS.phone);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    await settle();
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('link', { name: 'Rhythm' }));
    await settle(120);
    await settle(120);
    expect(pathname()).toBe('/rhythm');
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull();
  });

  it('closes and gives way to the side menu when the window grows', async () => {
    await setUp();
    await openWeb('/today', WIDTHS.phone);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    await settle();
    await resizeTo(WIDTHS.laptop);
    await settle(120);
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull();
    expect(nav()).not.toBeNull();
    expect(document.body.style.overflow).toBe('');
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
    expect(screen.queryByTestId('web-menu-button')).toBeNull();
  });
});
