import '@/smoke/__testutils__/web-mocks';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useSmokeClock } from '@/smoke/__testutils__/app';
import { requests } from '@/smoke/__testutils__/server';
import { openWeb, setUp, tearDownWeb, WIDTHS } from '@/smoke/__testutils__/web';

/** web-build/PLAN.md, B8: a mouse can't pull the page down, so the web updates prayer times with a button. */
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDownWeb();
  jest.useRealTimers();
});

it('offers Update in place of "pull down to update", and it works the times out again', async () => {
  await setUp();
  await openWeb('/prayer-times', WIDTHS.desktop);
  const update = await screen.findByLabelText('Update prayer times');
  expect(screen.queryByText(/pull down to update/)).toBeNull();
  const before = requests.filter((r) => r === 'POST /prayer-times/refresh').length;
  fireEvent.click(update);
  await waitFor(() => expect(requests.filter((r) => r === 'POST /prayer-times/refresh').length).toBe(before + 1));
  await waitFor(() => expect(screen.queryByLabelText('Updating times')).toBeNull());
  expect(screen.queryByText('Couldn’t update prayer times')).toBeNull();
  expect(screen.getByText(/^Calculated · updated at/)).toBeTruthy();
  // the same button is still there, so focus isn't lost
  expect(screen.getByLabelText('Update prayer times')).toBe(update);
});
