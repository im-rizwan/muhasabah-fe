import '@/smoke/__testutils__/web-mocks';
import { screen } from '@testing-library/react';
import { useSmokeClock } from '@/smoke/__testutils__/app';
import { openWeb, setUp, tearDownWeb, WIDTHS } from '@/smoke/__testutils__/web';

/** web-build/PLAN.md, B3 (guide 1, Web, Today dashboard): two columns on a wide window, one below 1200px. */
// The smoke data's day, so Today shows a day in use (not the welcome back after quiet days)
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDownWeb();
  jest.useRealTimers();
});

it.each([1200, WIDTHS.desktop, WIDTHS.wide])('puts the day and its prayers beside the rest of the day at %ipx', async (width) => {
  await setUp();
  await openWeb('/today', width);
  expect(await screen.findByText('Also today')).toBeTruthy();
  expect(screen.getByTestId('today-columns')).toBeTruthy();
  expect(screen.getByText('Salah today')).toBeTruthy();
  // what there is to do leads the other column, then the rest of the day
  const secondary = screen.getByTestId('today-secondary').textContent ?? '';
  const order = ['Your routine', 'Tasks', 'Log something', 'Also today'].map((title) => secondary.indexOf(title));
  expect(order[0]).toBeGreaterThanOrEqual(0);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});

it.each([WIDTHS.phone, WIDTHS.tablet, WIDTHS.laptop, 1199])('keeps one column at %ipx', async (width) => {
  await setUp();
  await openWeb('/today', width);
  expect(await screen.findByText('Also today')).toBeTruthy();
  expect(screen.queryByTestId('today-columns')).toBeNull();
});

it('welcomes someone back over the whole day, nothing taken away', async () => {
  // A week after the smoke data's day: quiet days, so Today offers the welcome back
  jest.setSystemTime(new Date(2026, 11, 21, 14, 0));
  await setUp();
  await openWeb('/today', WIDTHS.desktop);
  expect(await screen.findByText('Welcome back')).toBeTruthy();
  expect(screen.getByTestId('today-columns')).toBeTruthy();
  expect(screen.getByText('Your routine')).toBeTruthy();
  expect(screen.getByText('Log something')).toBeTruthy();
});
