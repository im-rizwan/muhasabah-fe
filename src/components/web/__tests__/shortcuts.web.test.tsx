import '@/smoke/__testutils__/web-mocks';
import { act, fireEvent, screen } from '@testing-library/react';
import { useSmokeClock } from '@/smoke/__testutils__/app';
import { openWeb, settle, setUp, tearDownWeb, WIDTHS } from '@/smoke/__testutils__/web';

/** web-build/PLAN.md C5: L logs the prayer that's due on Today, and ? lists the shortcuts. */
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDownWeb();
  jest.useRealTimers();
});

const press = async (key: string, target: Element | Document = document, code?: string) => {
  await act(async () => {
    fireEvent.keyDown(target, { key, code });
  });
  await settle();
};

it('logs the prayer that’s due when L is pressed on Today', async () => {
  await setUp();
  await openWeb('/today', WIDTHS.desktop);
  expect(await screen.findByLabelText('Dhuhr: Log when ready. Change')).toBeTruthy();
  await press('l');
  expect(await screen.findByLabelText(/^Dhuhr: Prayed/)).toBeTruthy();
  // a second L finds nothing due: Fajr, logged earlier, and the prayers ahead are left alone
  await press('l');
  expect(screen.getByLabelText(/^Dhuhr: Prayed/)).toBeTruthy();
  expect(screen.getByLabelText('Asr: Upcoming')).toBeTruthy();
});

it('answers the same key on an Arabic keyboard, where L types م', async () => {
  await setUp();
  await openWeb('/today', WIDTHS.desktop);
  expect(await screen.findByLabelText('Dhuhr: Log when ready. Change')).toBeTruthy();
  await press('م', document, 'KeyL');
  expect(await screen.findByLabelText(/^Dhuhr: Prayed/)).toBeTruthy();
});

it('does nothing for L while a dialog is open', async () => {
  await setUp();
  await openWeb('/today', WIDTHS.desktop);
  expect(await screen.findByLabelText('Dhuhr: Log when ready. Change')).toBeTruthy();
  await press('?');
  expect(await screen.findByText('Keyboard shortcuts')).toBeTruthy();
  await press('l');
  expect(screen.getByLabelText('Dhuhr: Log when ready. Change')).toBeTruthy();
});

it('ignores shortcuts while the person is typing in a field', async () => {
  await setUp();
  await openWeb('/settings/profile', WIDTHS.desktop);
  const name = await screen.findByLabelText('Your name');
  name.focus();
  await press('?', name);
  expect(screen.queryByText('Keyboard shortcuts')).toBeNull();
});

it('lists the shortcuts when ? is pressed, once', async () => {
  await setUp();
  await openWeb('/growth', WIDTHS.desktop);
  await press('؟');
  expect(await screen.findByText('Keyboard shortcuts')).toBeTruthy();
  expect(screen.getByText('Log the prayer that’s due, on Today')).toBeTruthy();
  // a second ? behind the open list does nothing more
  await press('?');
  expect(screen.getAllByText('Keyboard shortcuts')).toHaveLength(1);
});
