import '@/smoke/__testutils__/web-mocks';
import { fireEvent, screen } from '@testing-library/react';
import { PRIVACY } from '@/features/privacy/words';
import { openWeb, setUp, tearDownWeb, WIDTHS } from '@/smoke/__testutils__/web';

/** web-build/PLAN.md, B1: signed-out screens become a centred card with the logo above it from 600px. */
afterEach(tearDownWeb);

const logo = () => screen.queryByRole('img', { name: 'Muhasabah' });

it.each([
  ['/sign-in', 'Welcome back'],
  ['/register', 'Create your account'],
  ['/forgot', 'Reset your password'],
  ['/welcome', 'A quiet place to return to yourself'],
])('shows %s as a card under the logo on a wide window', async (url, heading) => {
  await setUp({ account: 'signedOut' });
  await openWeb(url, WIDTHS.desktop);
  expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
  expect(logo()).not.toBeNull();
});

it('keeps the phone layout, with no logo, on a phone-width window', async () => {
  await setUp({ account: 'signedOut' });
  await openWeb('/sign-in', WIDTHS.phone);
  expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy();
  expect(logo()).toBeNull();
});

it('shows one welcome page at a time in the card, and Continue moves on', async () => {
  await setUp({ account: 'signedOut' });
  await openWeb('/welcome', WIDTHS.laptop);
  expect(screen.queryByRole('heading', { name: 'See how far you’ve come' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByRole('heading', { name: 'Start small, and keep it' })).toBeTruthy();
});

it('uses the card from 600px (a tablet), and on the done screens', async () => {
  await setUp({ account: 'signedOut' });
  await openWeb('/reset-done', WIDTHS.tablet);
  expect(screen.getByRole('heading', { name: 'Password changed' })).toBeTruthy();
  expect(logo()).not.toBeNull();
});

it('jumps to the last welcome page with Skip, where the dots say so', async () => {
  await setUp({ account: 'signedOut' });
  await openWeb('/welcome', WIDTHS.desktop);
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  expect(await screen.findByRole('heading', { name: PRIVACY.title })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Page 6 of 6' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
});
