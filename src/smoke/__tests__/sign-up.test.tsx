import '../__testutils__/mocks';
import { Keyboard, Linking } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { authApi } from '@/api/auth';
import { ApiError } from '@/api/errors';
import { Config } from '@/constants/config';
import { AGREE_MISSED, AGREE_WORDS } from '@/features/auth/AgreeBox';
import { __forgetAgeForTests } from '@/features/auth/AgeQuestion';
import { NOT_OFFERED } from '@/features/auth/agreement';
import { useAuthStore } from '@/store/auth';
import { openApp, pathname, press, setUp, settle, tearDown } from '../__testutils__/app';
import { requests } from '../__testutils__/server';

/** What signing up asks before anything is sent: the age, and the yes to the Terms. */
const PAGES = { termsUrl: 'https://pages.example/terms', privacyUrl: 'https://pages.example/privacy', termsVersion: '2027-01-15' };
const NO_PAGES = { termsUrl: '', privacyUrl: '', termsVersion: '' };
let register: jest.SpyInstance;
let open: jest.SpyInstance;

beforeEach(async () => {
  await setUp({ account: 'signedOut' });
  register = jest.spyOn(authApi, 'register').mockResolvedValue({ email: 'new@example.com', message: '' } as never);
  open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  open.mockClear(); // it's a mock already, and remembers the test before
});
afterEach(async () => {
  await tearDown();
  Object.assign(Config, NO_PAGES);
  __forgetAgeForTests();
  jest.restoreAllMocks();
});

const choose = (name: string) => press(screen.getByRole('radio', { name }));
const button = (name: string) => screen.getByRole('button', { name });
const asAdult = async () => {
  await openApp('/register');
  await choose('18 or over');
  await press(button('Continue'));
};
const fill = async () => {
  await fireEvent.changeText(screen.getByLabelText('Email'), 'New@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'Quiet-dawn24');
};

describe('the age, before anything else', () => {
  it('asks it first, chooses nothing itself and doesn’t say which answer is needed', async () => {
    await openApp('/register');
    expect(screen.getByRole('header', { name: 'How old are you?' })).toBeTruthy();
    expect(screen.getByText(NOT_OFFERED)).toBeTruthy();
    for (const name of ['Under 18', '18 or over']) expect(screen.getByRole('radio', { name })).not.toBeChecked();
    expect(screen.queryByText(/adult|have to be|must be/i)).toBeNull();
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(screen.queryByLabelText('Password')).toBeNull();
    // Without an answer there's no going on
    await press(button('Continue'));
    expect(screen.getByRole('header', { name: 'How old are you?' })).toBeTruthy();
  });

  it('lets a slip be put right before going on', async () => {
    await openApp('/register');
    await choose('Under 18');
    await choose('18 or over');
    await press(button('Continue'));
    expect(screen.getByRole('header', { name: 'Create your account' })).toBeTruthy();
  });

  it('is a kind no under 18, with nothing sent or kept, and it stays while the app is open', async () => {
    const before = requests.length;
    const keep = jest.requireMock('@/services/kv-storage') as Record<string, unknown>;
    const written = Object.values(keep).flatMap((it) => (jest.isMockFunction(it) ? it.mock.calls : []));
    await openApp('/register');
    await choose('Under 18');
    await press(button('Continue'));
    expect(screen.getByRole('header', { name: 'Muhasabah is for adults for now' })).toBeTruthy();
    expect(screen.queryByLabelText('Email')).toBeNull();
    // Back, and in again: no second try
    await press(button('Back to the start'));
    expect(pathname()).toBe('/welcome');
    await act(async () => router.push('/register'));
    await settle();
    expect(screen.getByRole('header', { name: 'Muhasabah is for adults for now' })).toBeTruthy();
    expect(requests.length).toBe(before);
    expect(register).not.toHaveBeenCalled();
    expect(Object.values(keep).flatMap((it) => (jest.isMockFunction(it) ? it.mock.calls : []))).toEqual(written);
    // Whoever has an account still signs in on this phone
    await act(async () => router.replace('/sign-in'));
    await settle();
    expect(screen.getByRole('header', { name: 'Welcome back' })).toBeTruthy();
  });

  it('isn’t asked again when somebody comes back from the code to change the email', async () => {
    await asAdult();
    await fill();
    await press(button('Create account'));
    expect(pathname()).toBe('/verify');
    await press(screen.getByText('Change email'));
    expect(screen.getByRole('header', { name: 'Create your account' })).toBeTruthy();
  });
});

describe('the box to agree', () => {
  it('isn’t there before the pages are, and then no version is sent', async () => {
    await asAdult();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(/agree/i)).toBeNull();
    await fill();
    await press(button('Create account'));
    expect(register).toHaveBeenCalledWith('new@example.com', 'Quiet-dawn24', undefined);
  });

  it('isn’t ticked beforehand, holds sign-up back until it is, and sends the version', async () => {
    Object.assign(Config, PAGES);
    await asAdult();
    const box = () => screen.getByRole('checkbox', { name: AGREE_WORDS });
    expect(box()).not.toBeChecked();
    await fill();
    const away = jest.spyOn(Keyboard, 'dismiss');
    await press(button('Create account'));
    expect(away).toHaveBeenCalled();
    expect(screen.getByText(AGREE_MISSED)).toBeTruthy();
    expect(register).not.toHaveBeenCalled();
    await press(box());
    expect(box()).toBeChecked();
    expect(screen.queryByText(AGREE_MISSED)).toBeNull();
    // It can be taken back
    await press(box());
    expect(box()).not.toBeChecked();
    await press(box());
    await press(button('Create account'));
    expect(register).toHaveBeenCalledTimes(1);
    expect(register).toHaveBeenCalledWith('new@example.com', 'Quiet-dawn24', '2027-01-15');
    expect(pathname()).toBe('/verify');
  });

  it('opens each page from its own words, without ticking the box', async () => {
    Object.assign(Config, PAGES);
    await asAdult();
    await press(screen.getByRole('link', { name: 'Terms' }));
    await press(screen.getByRole('link', { name: 'Privacy Policy' }));
    expect(open.mock.calls).toEqual([[PAGES.termsUrl], [PAGES.privacyUrl]]);
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });

  it('says to update the app when the server wants a newer yes', async () => {
    Object.assign(Config, PAGES);
    register.mockRejectedValue(new ApiError(403, 'TERMS_NOT_AGREED', ''));
    await asAdult();
    await fill();
    await press(screen.getByRole('checkbox'));
    await press(button('Create account'));
    expect(screen.getByText('Please update Muhasabah')).toBeTruthy();
    expect(pathname()).toBe('/register');
  });
});

it('Your privacy links both pages once they are there, and nothing before', async () => {
  await setUp();
  await openApp('/settings/privacy');
  expect(screen.getByRole('header', { name: 'Your privacy' })).toBeTruthy();
  expect(screen.queryByText('In full')).toBeNull();
  await tearDown();
  Object.assign(Config, PAGES);
  await setUp();
  await openApp('/settings/privacy');
  await press(button('Privacy Policy'));
  await press(button('Terms'));
  expect(open.mock.calls).toEqual([[PAGES.privacyUrl], [PAGES.termsUrl]]);
  expect(useAuthStore.getState().status).toBe('signedIn');
});
