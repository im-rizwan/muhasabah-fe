import '../__testutils__/mocks';
import { screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { openApp, openAppWith, pathname, press, settle, setUp, tearDown, useSmokeClock } from '../__testutils__/app';

/**
 * What a release build relies on: a screen that throws shows a calm,
 * recoverable screen (never a red box or a closed app), an unknown link shows
 * the app's own not-found screen, and the developer gallery is out of reach.
 */

const CRASHED = 'Something went wrong on this screen';
let throwing = true;
function Boom() {
  if (throwing) throw new Error('boom: a screen failed to draw');
  return <Text>Drawn after all</Text>;
}

/** React logs the error a boundary caught; that, and only that, is expected here. */
let logged: string[] = [];
beforeEach(() => {
  useSmokeClock();
  throwing = true;
  logged = [];
  jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')));
  jest.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')));
});
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
  jest.restoreAllMocks();
  expect(logged.filter((l) => !/boom: a screen failed to draw/.test(l))).toEqual([]);
});

describe('a signed-in screen that throws', () => {
  it('shows the calm screen with Try again and Go to Today, and Go to Today works', async () => {
    await setUp();
    await openAppWith({ './(app)/boom.tsx': Boom }, '/boom');
    expect(await screen.findByText(CRASHED)).toBeTruthy();
    expect(screen.getByText('Your entries are saved. Try again, and if it keeps happening, close and reopen the app.')).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
    await press(screen.getByText('Go to Today'));
    await waitFor(() => expect(pathname()).toBe('/today'));
    expect(await screen.findByText('Good afternoon, Aisha')).toBeTruthy();
    expect(screen.queryByText(CRASHED)).toBeNull();
  });

  it('draws the screen again on Try again once it can', async () => {
    await setUp();
    await openAppWith({ './(app)/boom.tsx': Boom }, '/boom');
    expect(await screen.findByText(CRASHED)).toBeTruthy();
    throwing = false;
    await press(screen.getByText('Try again'));
    expect(await screen.findByText('Drawn after all')).toBeTruthy();
  });
});

describe('a screen outside sign-in that throws', () => {
  it('shows the calm screen from the root, with Try again only (there is no navigator to leave with)', async () => {
    await setUp({ account: 'signedOut' });
    await openAppWith({ './boom.tsx': Boom }, '/boom');
    expect(await screen.findByText(CRASHED)).toBeTruthy();
    expect(screen.queryByText('Go to Today')).toBeNull();
    throwing = false;
    await press(screen.getByText('Try again'));
    expect(await screen.findByText('Drawn after all')).toBeTruthy();
  });
});

describe('a link to a page the app does not have', () => {
  it('shows the app’s own not-found screen, never expo-router’s developer screen, and Go to the start leads on', async () => {
    await setUp();
    await openApp('/no/such/page');
    expect(await screen.findByText('This page isn’t here')).toBeTruthy();
    expect(screen.queryByText('Unmatched Route')).toBeNull();
    expect(screen.queryByText('Sitemap')).toBeNull();
    await press(screen.getByText('Go to the start'));
    await waitFor(() => expect(pathname()).toBe('/today'));
    await settle();
  });

  it('leads a signed-out person to Sign in', async () => {
    await setUp({ account: 'signedOut' });
    await openApp('/no/such/page');
    await press(await screen.findByText('Go to the start'));
    await waitFor(() => expect(pathname()).toBe('/sign-in'));
  });
});

describe('the start (Opening)', () => {
  it('opens with the session already known, as when Android relaunches the app with its state kept', async () => {
    // Before: router.replace ran in a plain effect, before the root navigator mounted, and threw
    await setUp({ account: 'signedIn' });
    await openApp('/');
    await waitFor(() => expect(pathname()).toBe('/today'));
    await settle();
    expect(await screen.findByText('Good afternoon, Aisha')).toBeTruthy();
  });

  it('opens signed out with the person already known to be signed out', async () => {
    await setUp({ account: 'signedOut' });
    await openApp('/');
    await waitFor(() => expect(pathname()).toBe('/sign-in'));
  });
});

describe('the developer gallery', () => {
  const globals = globalThis as unknown as { __DEV__: boolean };
  const dev = globals.__DEV__;
  afterEach(() => {
    globals.__DEV__ = dev;
  });

  it('is out of reach in a release build: muhasabah://dev/components goes to the start', async () => {
    globals.__DEV__ = false;
    await setUp();
    await openApp('/dev/components');
    await waitFor(() => expect(pathname()).toBe('/today'));
    await settle();
    expect(screen.queryByText('Sign-in and security')).toBeNull();
  });
});
