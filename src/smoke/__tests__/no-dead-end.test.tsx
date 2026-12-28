import '../__testutils__/mocks';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { authApi } from '@/api/auth';
import { ApiError } from '@/api/errors';
import { usersApi } from '@/api/users';
import { __forgetAgeForTests } from '@/features/auth/AgeQuestion';
import { codeSent, forgetBegun } from '@/features/auth/begun';
import { signUpStore } from '@/services/tokens';
import { useAuthStore } from '@/store/auth';
import { messages } from '@/utils/validators';
import { openApp, pathname, press, setUp, settle, tearDown } from '../__testutils__/app';

/** Nobody waits for a code that never comes: every page says what happened and what to do next. */
const EMAIL = 'new@example.com';
const button = (name: string) => screen.getByRole('button', { name });
const refuse = (status: number, code: string, wait: number | null = null) => new ApiError(status, code, '', wait);
const register = () => jest.spyOn(authApi, 'register');
const verify = () => jest.spyOn(authApi, 'verifyEmail');
const resend = () => jest.spyOn(authApi, 'resendVerification');

beforeEach(async () => {
  await setUp({ account: 'signedOut' });
  jest.spyOn(authApi, 'signUpOf').mockReturnValue('N1');
});
afterEach(async () => {
  await tearDown();
  forgetBegun();
  await settle();
  __forgetAgeForTests();
  jest.restoreAllMocks();
});

const signUp = async (email = EMAIL) => {
  await openApp('/register');
  await press(screen.getByRole('radio', { name: '18 or over' }));
  await press(button('Continue'));
  await fireEvent.changeText(screen.getByLabelText('Email'), email);
  await fireEvent.changeText(screen.getByLabelText('Password'), 'Quiet-dawn24');
  await press(button('Create account'));
};
const codePage = async (sentAgo = 0) => {
  const now = Date.now();
  jest.spyOn(Date, 'now').mockReturnValue(now - sentAgo);
  codeSent(EMAIL);
  jest.spyOn(Date, 'now').mockRestore();
  await openApp('/verify');
};
const type = async (code = '123456') => {
  await fireEvent.changeText(screen.getByLabelText('Code from your email'), code);
  await settle();
};

describe('signing up with an address that has an account', () => {
  beforeEach(() => void register().mockRejectedValue(refuse(409, 'EMAIL_TAKEN')));

  it('says so on the page itself, with what was typed still there', async () => {
    await signUp(' New@Example.com ');
    expect(pathname()).toBe('/register');
    expect(screen.getByText('You already have an account')).toBeTruthy();
    expect(screen.getByText(EMAIL)).toBeTruthy();
    expect(screen.getByLabelText('Email').props.value).toBe(' New@Example.com ');
    expect(screen.getByLabelText('Password').props.value).toBe('Quiet-dawn24');
    expect(screen.queryByRole('button', { name: 'Create account' })).toBeNull();
    expect(await signUpStore.get()).toBeNull();
  });

  it('signs in with that address, and Back finds the page as it was', async () => {
    await signUp();
    await press(button('Sign in'));
    expect(pathname()).toBe('/sign-in');
    expect(screen.getByLabelText('Email').props.value).toBe(EMAIL);
    expect(screen.getByLabelText('Password').props.value).toBe('');
    await press(button('Back'));
    expect(screen.getByText('You already have an account')).toBeTruthy();
    expect(screen.getByLabelText('Password').props.value).toBe('Quiet-dawn24');
  });

  it('leads to a new password with that address, and from there to Sign in', async () => {
    await signUp();
    await press(button('Forgot password?'));
    expect(pathname()).toBe('/forgot');
    expect(screen.getByLabelText('Email').props.value).toBe(EMAIL);
    await press(screen.getByText('Sign in'));
    expect(pathname()).toBe('/sign-in');
    expect(screen.getByLabelText('Email').props.value).toBe(EMAIL);
  });

  it('goes on with the address put right', async () => {
    const sent = register().mockRejectedValueOnce(refuse(409, 'EMAIL_TAKEN')).mockResolvedValue({ email: '', message: '' } as never);
    await signUp();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'newer@example.com');
    expect(screen.queryByText('You already have an account')).toBeNull();
    // Typed back, it needn't ask the server again to say it
    await fireEvent.changeText(screen.getByLabelText('Email'), EMAIL);
    expect(screen.getByText('You already have an account')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'newer@example.com');
    await press(button('Create account'));
    expect(sent).toHaveBeenLastCalledWith('newer@example.com', 'Quiet-dawn24', undefined);
    expect(pathname()).toBe('/verify');
  });
});

describe('the page for the code', () => {
  it('has Sign in for whoever has an account, also with a server that doesn’t tell', async () => {
    await codePage();
    expect(screen.queryByText(/The email has a 6/)).toBeNull();
    expect(screen.getByText('Then you already have an account with this address, and the email says so.')).toBeTruthy();
    await press(button('Forgot password?'));
    expect(pathname()).toBe('/forgot');
    expect(screen.getByLabelText('Email').props.value).toBe(EMAIL);
    await press(button('Back'));
    await press(button('Sign in'));
    expect(pathname()).toBe('/sign-in');
    expect(screen.getByLabelText('Email').props.value).toBe(EMAIL);
  });

  it('a wrong code says what to do', async () => {
    verify().mockRejectedValue(refuse(422, 'OPERATIONAL_ERROR'));
    await codePage();
    await type();
    expect(screen.getByText(messages.codeWrong)).toBeTruthy();
    expect(screen.queryByText('Your email may be confirmed already')).toBeNull();
  });

  it('an answer that got lost: the next try may be refused because the first one worked', async () => {
    verify().mockRejectedValueOnce(refuse(0, 'NETWORK_ERROR')).mockRejectedValue(refuse(422, 'OPERATIONAL_ERROR'));
    await codePage();
    await type();
    expect(screen.getByText('Couldn’t reach Muhasabah')).toBeTruthy();
    await press(button('Confirm email'));
    expect(screen.queryByText('Couldn’t reach Muhasabah')).toBeNull();
    expect(screen.getByText('Your email may be confirmed already')).toBeTruthy();
    await press(button('Sign in'));
    expect(pathname()).toBe('/sign-in');
  });

  it.each([['the code', verify], ['a new code', resend]])('confirmed already, says the server to %s: on to Sign in', async (what, call) => {
    call().mockRejectedValue(refuse(409, 'EMAIL_TAKEN'));
    await codePage(what === 'the code' ? 0 : 11 * 60_000);
    if (what === 'the code') await type();
    else await press(button('Send a new code'));
    expect(pathname()).toBe('/sign-in');
    expect(screen.getByText(what === 'the code' ? 'Your email is already confirmed' : 'You already have an account')).toBeTruthy();
    expect(screen.getByLabelText('Email').props.value).toBe(EMAIL);
    expect(await signUpStore.get()).toBeNull();
  });

  it('expired, and too many asked for: says when, and doesn’t say that the last one still works', async () => {
    resend().mockRejectedValue(refuse(429, 'RATE_LIMITED', 300));
    await codePage(11 * 60_000);
    expect(screen.getByText('This code has expired')).toBeTruthy();
    await press(button('Send a new code'));
    expect(button('Try again in 5 minutes')).toBeDisabled();
    expect(screen.queryByText(/still works/)).toBeNull();
  });

  it('a sign-up that has run out begins again with the same address', async () => {
    resend().mockRejectedValue(refuse(404, 'SIGN_UP_NOT_FOUND'));
    await codePage(11 * 60_000);
    await press(button('Send a new code'));
    expect(screen.getByText('This sign-up has run out')).toBeTruthy();
    await press(button('Create your account again'));
    expect(pathname()).toBe('/register');
  });

  it.each([
    ['EMAIL_LIMIT', 'We can’t send any more emails today'],
    ['EMAIL_SERVICE_ERROR', 'The email didn’t go out'],
  ])('no email can go out (%s): says so', async (code, title) => {
    resend().mockRejectedValue(refuse(503, code));
    await codePage(11 * 60_000);
    await press(button('Send a new code'));
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.queryByText('New code sent')).toBeNull();
  });
});

describe('closed while they looked for the code', () => {
  it('opens on the page for it, says that the code is too old, and Back ends it', async () => {
    const again = jest.spyOn(authApi, 'goOnWith');
    await signUpStore.set({ email: EMAIL, signUp: 'N7', sentAt: Date.now() - 20 * 60_000 });
    await openApp('/');
    expect(pathname()).toBe('/verify');
    expect(again).toHaveBeenCalledWith(EMAIL, 'N7');
    expect(screen.getByText(EMAIL)).toBeTruthy();
    expect(screen.getByText('This code has expired')).toBeTruthy();
    await press(screen.getByText('Change email'));
    expect(pathname()).toBe('/register');
    expect(await signUpStore.get()).toBeNull();
  });

  it('keeps the address, the number and the time, and no password', async () => {
    register().mockResolvedValue({ email: EMAIL, message: '' } as never);
    await signUp();
    expect(await signUpStore.get()).toEqual({ email: EMAIL, signUp: 'N1', sentAt: expect.any(Number) });
  });

  it('is over after a day, and once somebody is signed in', async () => {
    await signUpStore.set({ email: EMAIL, signUp: 'N7', sentAt: Date.now() - 25 * 3600_000 });
    await openApp('/');
    expect(pathname()).toBe('/sign-in');
    expect(await signUpStore.get()).toBeNull();
    await signUpStore.set({ email: EMAIL, signUp: 'N7', sentAt: Date.now() });
    await act(async () => useAuthStore.getState().startSession({ user: { id: 'u9', email: EMAIL }, tokens: { accessToken: 'a', refreshToken: 'r' } } as never));
    expect(await signUpStore.get()).toBeNull();
  });
});

it('signing in rests for 15 minutes after wrong passwords, and then the fields are back', async () => {
  jest.spyOn(authApi, 'login').mockRejectedValue(refuse(401, 'PASSWORD_RESET_REQUIRED'));
  await openApp('/sign-in');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'Quiet-dawn24');
  await press(button('Sign in'));
  expect(screen.getByText('Let’s make sure it’s you')).toBeTruthy();
  expect(screen.queryByLabelText('Password')).toBeNull();
  const now = Date.now();
  jest.spyOn(Date, 'now').mockImplementation(() => now + 15 * 60_000);
  await settle(500);
  expect(screen.getByLabelText('Password')).toBeTruthy();
});

it('changing the email in Settings says at once that an address is taken, or already theirs', async () => {
  await setUp();
  jest.spyOn(usersApi, 'requestEmailChange').mockRejectedValue(refuse(409, 'EMAIL_TAKEN'));
  await openApp('/account/email');
  await fireEvent.changeText(screen.getByLabelText('Current password'), 'Quiet-dawn24');
  await fireEvent.changeText(screen.getByLabelText('New email'), EMAIL);
  await press(button('Send code'));
  expect(screen.getByText(messages.emailTaken)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('New email'), useAuthStore.getState().user!.email);
  await press(button('Send code'));
  expect(screen.getByText(messages.emailSame)).toBeTruthy();
});
