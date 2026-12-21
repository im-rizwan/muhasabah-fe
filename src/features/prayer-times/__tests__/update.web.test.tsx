import '@/smoke/__testutils__/web-mocks';
import { fireEvent, screen } from '@testing-library/react';
import { useSmokeClock } from '@/smoke/__testutils__/app';
import { openWeb, setUp, tearDownWeb, WIDTHS } from '@/smoke/__testutils__/web';

/** web-build/PLAN.md, B8: a mouse can't pull the page down, so the web updates prayer times with a button. */
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDownWeb();
  jest.useRealTimers();
});

it('offers Update in place of "pull down to update"', async () => {
  await setUp();
  await openWeb('/prayer-times', WIDTHS.desktop);
  const update = await screen.findByText('Update');
  expect(screen.queryByText(/pull down to update/)).toBeNull();
  fireEvent.click(update);
  // the times are worked out again and the card stays
  expect(await screen.findByText(/^Calculated · updated at/)).toBeTruthy();
});
