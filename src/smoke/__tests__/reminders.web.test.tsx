import '../__testutils__/web-mocks';
import { act, fireEvent, screen } from '@testing-library/react';
import { outbox } from '@/sync';
import { openWeb, settle, setUp, tearDownWeb, WIDTHS } from '../__testutils__/web';

/** Reminders on the website: it sets them for the phones, and can't bring any itself. */
afterEach(tearDownWeb);

const press = async (el: HTMLElement) => {
  await act(async () => void fireEvent.click(el));
  await settle();
};
const shared = () => outbox.entries.filter((e) => e.path === '/reminders').map((e) => e.body);

it('sends a new habit’s reminder to their phones, and nothing else about how they are reminded', async () => {
  await setUp();
  await openWeb('/plan/start', WIDTHS.phone);
  await press(await screen.findByRole('button', { name: /^Add something else/ }));
  await press(await screen.findByText('Drink water'));
  await press(await screen.findByText('Done', undefined, { timeout: 5000 }));
  await press(await screen.findByText(/^Start with /));
  await settle(300);
  expect(shared()).toEqual([{ habits: [{ id: expect.any(String), reminder: { way: 'SPREAD' } }] }]);
}, 60_000);
