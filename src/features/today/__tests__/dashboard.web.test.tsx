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
  // the intentions lead the wider column, then the rest of the day
  const secondary = screen.getByTestId('today-secondary').textContent ?? '';
  expect(secondary.indexOf('Holding this week')).toBeLessThan(secondary.indexOf('Also today'));
});

it.each([WIDTHS.phone, WIDTHS.tablet, WIDTHS.laptop, 1199])('keeps one column at %ipx', async (width) => {
  await setUp();
  await openWeb('/today', width);
  expect(await screen.findByText('Also today')).toBeTruthy();
  expect(screen.queryByTestId('today-columns')).toBeNull();
});

it('keeps the welcome-back day to its prayers alone, with no empty second column', async () => {
  // A week after the smoke data's day: quiet days, so Today offers the welcome back
  jest.setSystemTime(new Date(2026, 11, 21, 14, 0));
  await setUp();
  await openWeb('/today', WIDTHS.desktop);
  expect(await screen.findByText('Welcome back')).toBeTruthy();
  expect(screen.getByTestId('today-columns')).toBeTruthy();
  expect(screen.queryByTestId('today-secondary')).toBeNull();
  expect(screen.queryByText('Also today')).toBeNull();
});
