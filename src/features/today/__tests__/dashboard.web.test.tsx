import '@/smoke/__testutils__/web-mocks';
import { fireEvent, screen, waitFor } from '@testing-library/react';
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
  expect(await screen.findByTestId('day-tabs')).toBeTruthy();
  expect(screen.getByTestId('today-columns')).toBeTruthy();
  expect(screen.getByText(/^(Salah|Ibadah) today$/)).toBeTruthy();
  // the Quran stays with the prayers; what else there is to do leads the other column, then the phone and the rest of the day
  expect(screen.getByTestId('today-secondary').contains(screen.getByTestId('quran-today'))).toBe(false);
  const secondary = screen.getByTestId('today-secondary').textContent ?? '';
  const order = ['Routine', 'Screen time', 'This is in the phone app', 'Log something', 'Logged today'].map((title) => secondary.indexOf(title));
  expect(order[0]).toBeGreaterThanOrEqual(0);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});

it.each([WIDTHS.phone, WIDTHS.tablet, WIDTHS.laptop, 1199])('keeps one column at %ipx', async (width) => {
  await setUp();
  await openWeb('/today', width);
  expect(await screen.findByTestId('day-tabs')).toBeTruthy();
  expect(screen.queryByTestId('today-columns')).toBeNull();
});

it('welcomes someone back over the whole day, nothing taken away', async () => {
  // A week after the smoke data's day: quiet days, so Today offers the welcome back
  jest.setSystemTime(new Date(2026, 11, 21, 14, 0));
  await setUp();
  await openWeb('/today', WIDTHS.desktop);
  expect(await screen.findByText('Welcome back')).toBeTruthy();
  expect(screen.getByTestId('today-columns')).toBeTruthy();
  expect(screen.getByTestId('day-tabs')).toBeTruthy();
  expect(screen.getByText(/^Log something/)).toBeTruthy();
});

it('says that screen time is in the phone app, and can be taken off this page and put back', async () => {
  await setUp();
  await openWeb('/today', WIDTHS.phone);
  const place = await screen.findByTestId('screen-time-today');
  expect(place.textContent).toContain('A browser can’t see how long you use your phone.');
  fireEvent.click(screen.getByRole('button', { name: 'Screen time on Today' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Take it off Today' }));
  await waitFor(() => expect(screen.queryByTestId('screen-time-today')).toBeNull());
  fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
  expect(await screen.findByTestId('screen-time-today')).toBeTruthy();
});
