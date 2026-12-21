import '@/smoke/__testutils__/web-mocks';
import { fireEvent, screen, within } from '@testing-library/react';
import { openWeb, settle, setUp, tearDownWeb, WIDTHS } from '@/smoke/__testutils__/web';

/** web-build/PLAN.md C2: a page fades in and rises 8px when you move to it, not on the first load. */
const animate = jest.fn();
beforeAll(() => {
  (HTMLElement.prototype as unknown as { animate: jest.Mock }).animate = animate;
});
afterAll(() => {
  delete (HTMLElement.prototype as unknown as { animate?: jest.Mock }).animate;
});
afterEach(async () => {
  animate.mockClear();
  await tearDownWeb();
});

it('animates the page region on navigation only', async () => {
  await setUp();
  await openWeb('/today', WIDTHS.desktop);
  expect(animate).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Growth' }));
  await settle();
  expect(animate).toHaveBeenCalledTimes(1);
  const [frames, options] = animate.mock.calls[0]!;
  expect(frames[0]).toEqual({ opacity: 0, transform: 'translateY(8px)' });
  expect(options).toMatchObject({ duration: 220 });
  expect(animate.mock.contexts[0]).toBe(document.getElementById('main-content'));
});

it('keeps still when the browser asks for reduced motion', async () => {
  const matchMedia = window.matchMedia;
  window.matchMedia = ((q: string) => ({ ...matchMedia(q), matches: q.includes('reduce') })) as typeof window.matchMedia;
  try {
    await setUp();
    await openWeb('/today', WIDTHS.desktop);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Growth' }));
    await settle();
    expect(animate).not.toHaveBeenCalled();
  } finally {
    window.matchMedia = matchMedia;
  }
});
