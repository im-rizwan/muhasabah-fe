import { screen, waitFor } from '@testing-library/react-native';
import { useConnectionCheck } from '@/features/settings/connection';
import { openApp, pathname, setUp, tearDown, useSmokeClock } from './app';
import { guardConsole } from './guard';
import { ROUTES, type SmokeRoute, type State } from './routes';
import { expectColoursToFollow } from './scheme';
import { SMOKE_NEW_USER, unanswered } from './server';

/** What the crash screen says (features/shared/ScreenError.tsx): it must never show in the walk. */
const CRASHED = 'Something went wrong on this screen';
const WAKING = 'Waking things up';

/** The states a route is opened in. Public screens load nothing until the person acts, so they are walked signed out. */
export function statesFor(route: SmokeRoute, wanted: readonly State[]): State[] {
  const all: Record<SmokeRoute['access'], State[]> = {
    public: ['typical', 'error', 'offline', 'waking'],
    start: ['typical', 'empty', 'error', 'offline', 'waking', 'signedOut'],
    onboarding: ['typical', 'error', 'offline', 'waking', 'signedOut'],
    signedIn: ['typical', 'empty', 'error', 'offline', 'waking', 'signedOut'],
    dev: ['typical'],
  };
  return all[route.access].filter((s) => wanted.includes(s));
}

/** What a route should show in a state, and where it should land. */
export function expectationOf(route: SmokeRoute, state: State): { lands: string; text: string | RegExp } {
  if (state === 'signedOut' && route.access !== 'public') return { lands: '/sign-in', text: 'Welcome back' };
  const lands = route.lands ?? route.url.split(/[?#]/)[0]!;
  const own = route.titles?.[state];
  if (own) return { lands, text: own };
  if (state === 'waking' && route.waitsForData) return { lands, text: WAKING };
  return { lands, text: route.title };
}

// Each walk can wait up to 4 s for the path and 4 s for the title: leave room on a slow CI runner
export const SMOKE_TEST_TIMEOUT_MS = 15_000;

/**
 * Opens every route of the inventory in each of `states`, inside the real
 * layouts, and checks it lands where it should, shows its words, never the
 * crash screen, asks the server nothing it can't answer, changes every colour
 * when the phone turns dark or light (scheme.ts), and logs nothing
 * (guard.ts: console.error / console.warn, act() warnings, unhandled rejections).
 */
export function walkRoutes(states: readonly State[]): void {
  beforeEach(useSmokeClock);
  afterEach(async () => {
    await tearDown();
    jest.useRealTimers();
  });
  // After tearDown, so anything logged while the screen unmounts is checked too
  guardConsole();

  for (const route of ROUTES) {
    const mine = statesFor(route, states);
    if (!mine.length) continue;
    describe(`${route.url} (${route.file})`, () => {
      for (const state of mine) {
        it(state, async () => {
          const server = state === 'signedOut' ? 'typical' : state;
          const account = route.access === 'public' || state === 'signedOut' ? 'signedOut' : route.access === 'start' ? 'booting' : 'signedIn';
          await setUp({ server, account, user: route.access === 'onboarding' ? SMOKE_NEW_USER : undefined });
          await openApp(route.url);
          const { lands, text } = expectationOf(route, state);
          // The start waits up to 2 s for the session check before opening on the device's copy
          await waitFor(() => expect(pathname()).toBe(lands), { timeout: 4000 });
          expect((await screen.findAllByText(text, {}, { timeout: 4000 })).length).toBeGreaterThan(0);
          expect(screen.queryByText(CRASHED)).toBeNull();
          expect(unanswered).toEqual([]);
          // Settings › Connection asks for half a second at least: let it end here, not while the test is clearing up
          if (state !== 'waking') await waitFor(() => expect(useConnectionCheck.getState().checking).toBe(false));
          // The gallery shows a theme of its own choosing
          if (route.access !== 'dev') await expectColoursToFollow(route.url);
        }, SMOKE_TEST_TIMEOUT_MS);
      }
    });
  }
}
