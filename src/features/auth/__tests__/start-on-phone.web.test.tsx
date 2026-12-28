import '@/smoke/__testutils__/web-mocks';
import { act, fireEvent, screen } from '@testing-library/react';
import { authApi } from '@/api/auth';
import { ApiError } from '@/api/errors';
import { arrivalApi } from '@/api/vault';
import { NOT_OFFERED } from '@/features/auth/agreement';
import { useAuthStore } from '@/store/auth';
import { openWeb, pathname, setUp, settle, tearDownWeb } from '@/smoke/__testutils__/web';

/** The website makes no accounts: they begin in the phone app, and a scan brings a browser in. */
const register = jest.spyOn(authApi, 'register');
const press = async (name: string, role = 'button') => {
  await act(async () => void fireEvent.click(screen.getByRole(role, { name })));
  await settle();
};
beforeEach(() => setUp({ account: 'signedOut' }));
afterEach(async () => {
  await tearDownWeb();
  expect(register).not.toHaveBeenCalled();
  jest.restoreAllMocks();
});

const noForm = () => {
  expect(screen.getByRole('heading', { name: 'Start on your phone' })).toBeTruthy();
  // Sign in may still lie under it; a new password is asked for nowhere
  expect(document.querySelectorAll('input[autocomplete="new-password"]')).toHaveLength(0);
  expect(screen.queryByRole('button', { name: 'Create account' })).toBeNull();
};

it.each(['/register', '/verify', '/register?email=a@b.c', '/register/'])('makes no account at %s, however somebody came there', async (address) => {
  await openWeb(address);
  noForm();
  expect(screen.getByText(NOT_OFFERED)).toBeTruthy();
  expect(pathname()).toBe('/register');
});

it('goes to the same page from Welcome and from Sign in', async () => {
  await openWeb('/welcome');
  await press('Skip');
  await press('Start on your phone');
  noForm();
  await press('Use email and password');
  expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy();
  expect(screen.queryByText('Create an account')).toBeNull();
  await act(async () => void fireEvent.click(screen.getByText('Start on your phone')));
  await settle();
  noForm();
});

it('sends somebody who never confirmed their email back to the phone', async () => {
  jest.spyOn(authApi, 'login').mockRejectedValue(new ApiError(401, 'EMAIL_NOT_VERIFIED', ''));
  const resend = jest.spyOn(authApi, 'resendVerification');
  await openWeb('/sign-in');
  const [email, password] = [...document.querySelectorAll('input')];
  fireEvent.change(email!, { target: { value: 'a@b.co' } });
  fireEvent.change(password!, { target: { value: 'Quiet-dawn24' } });
  await press('Sign in');
  expect(screen.getByText('Finish signing up on your phone')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Send me a code' })).toBeNull();
  expect(resend).not.toHaveBeenCalled();
});

it('shows a code to scan, which is nowhere in the address or in what the server is given', async () => {
  const begin = jest.spyOn(arrivalApi, 'begin').mockResolvedValue(undefined);
  jest.spyOn(arrivalApi, 'collect').mockResolvedValue({ state: 'waiting' });
  await openWeb('/register');
  await press('Sign in with your phone');
  expect(pathname()).toBe('/with-your-phone');
  expect(screen.getByRole('img', { name: 'A QR code for your phone to scan' })).toBeTruthy();
  expect(begin).toHaveBeenCalledTimes(1);
  expect(window.location.search + window.location.hash).toBe('');
  const given = JSON.stringify(begin.mock.calls);
  expect(given).not.toMatch(/MUHASABAH1/);
});

it('opens by its address, and from Sign in opened by its address, before anybody looked who is signed in', async () => {
  jest.spyOn(arrivalApi, 'begin').mockResolvedValue(undefined);
  jest.spyOn(arrivalApi, 'collect').mockResolvedValue({ state: 'waiting' });
  useAuthStore.setState({ status: 'booting', user: null });
  const { unmount } = await openWeb('/with-your-phone');
  expect(screen.getByRole('img', { name: 'A QR code for your phone to scan' })).toBeTruthy();
  await act(async () => unmount());
  useAuthStore.setState({ status: 'booting', user: null });
  await openWeb('/sign-in');
  await press('Sign in with your phone');
  expect(pathname()).toBe('/with-your-phone');
  expect(screen.getByRole('img', { name: 'A QR code for your phone to scan' })).toBeTruthy();
});
