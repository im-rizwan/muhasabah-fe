import '@/smoke/__testutils__/web-mocks';
import { fireEvent, screen } from '@testing-library/react';
import { useSmokeClock } from '@/smoke/__testutils__/app';
import { openWeb, setUp, tearDownWeb, WIDTHS } from '@/smoke/__testutils__/web';

/** web-build/PLAN.md, B6 (guide 1, Web, Rhythm): the calendar beside its totals from 1200px, one column below. */
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDownWeb();
  jest.useRealTimers();
});

/** The page is up: its numbers are always there once the month has loaded. */
const loaded = () => screen.findByText('In numbers');

it.each([1200, WIDTHS.desktop, WIDTHS.wide])('puts the month beside its numbers at %ipx', async (width) => {
  await setUp();
  await openWeb('/rhythm', width);
  expect(await loaded()).toBeTruthy();
  const columns = screen.getByTestId('rhythm-columns');
  const side = screen.getByTestId('rhythm-side');
  // the calendar on the left, the numbers and each area on the right
  expect(columns.textContent).toContain('How the shades work');
  expect(side.textContent).toContain('In numbers');
  expect(side.textContent).toContain('Area by area');
  expect(side.textContent).not.toContain('How the shades work');
});

it.each([WIDTHS.phone, WIDTHS.tablet, WIDTHS.laptop, 1199])('keeps one column at %ipx', async (width) => {
  await setUp();
  await openWeb('/rhythm', width);
  expect(await loaded()).toBeTruthy();
  expect(screen.queryByTestId('rhythm-columns')).toBeNull();
});

it('puts the week grid beside the week’s numbers on a wide window', async () => {
  await setUp();
  await openWeb('/rhythm', WIDTHS.desktop);
  expect(await loaded()).toBeTruthy();
  fireEvent.click(screen.getByText('Week'));
  // one row for each area, each day a square
  expect(await screen.findByLabelText(/^Monday 14 December, Dhikr: logged/)).toBeTruthy();
  expect(screen.getByTestId('rhythm-side').textContent).toContain('In numbers');
});

it('keeps the range line in place, with focus on Earlier, while an earlier month loads', async () => {
  await setUp();
  await openWeb('/rhythm', WIDTHS.desktop);
  expect(await loaded()).toBeTruthy();
  const earlier = screen.getByLabelText('Earlier');
  earlier.focus();
  fireEvent.click(earlier);
  expect(await screen.findByText('November 2026')).toBeTruthy();
  // the same button, still focused
  expect(screen.getByLabelText('Earlier')).toBe(earlier);
  expect(document.activeElement).toBe(earlier);
});
