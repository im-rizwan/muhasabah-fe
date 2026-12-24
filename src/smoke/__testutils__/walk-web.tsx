import { screen, waitFor } from '@testing-library/react';
import { useSmokeClock } from './app';
import { ROUTES, type State } from './routes';
import { expectColoursToFollow } from './scheme-web';
import { SMOKE_NEW_USER, unanswered } from './server';
import { expectationOf, SMOKE_TEST_TIMEOUT_MS, statesFor } from './walk';
import { openWeb, pathname, setUp, tearDownWeb } from './web';

const CRASHED = 'Something went wrong on this screen';

/**
 * The smoke walk (walk.tsx) on the web build: every route of the inventory,
 * in each state, at each window width, inside the real layouts and the web
 * frame. Each lands where it should, shows its words and never the crash
 * screen, and no style array reaches the page (jest.web.setup.js makes that
 * throw, as browsers do). Its colours follow the computer's light or dark
 * setting (scheme-web.ts).
 */
export function walkWebRoutes(states: readonly State[], widths: readonly number[]): void {
  beforeEach(useSmokeClock);
  afterEach(async () => {
    await tearDownWeb();
    jest.useRealTimers();
  });

  for (const width of widths) {
    for (const route of ROUTES) {
      const mine = statesFor(route, states);
      if (!mine.length) continue;
      describe(`${width}px ${route.url}`, () => {
        for (const state of mine) {
          it(state, async () => {
            const server = state === 'signedOut' ? 'typical' : state;
            const account = route.access === 'public' || state === 'signedOut' ? 'signedOut' : route.access === 'start' ? 'booting' : 'signedIn';
            await setUp({ server, account, user: route.access === 'onboarding' ? SMOKE_NEW_USER : undefined });
            await openWeb(route.url, width);
            const { lands, text } = expectationOf({ ...route, ...route.web }, state);
            await waitFor(() => expect(pathname()).toBe(lands), { timeout: 4000 });
            expect((await screen.findAllByText(text, {}, { timeout: 4000 })).length).toBeGreaterThan(0);
            expect(screen.queryByText(CRASHED)).toBeNull();
            expect(unanswered).toEqual([]);
            if (route.access !== 'dev') await expectColoursToFollow(`${width}px ${route.url}`);
          }, SMOKE_TEST_TIMEOUT_MS);
        }
      });
    }
  }
}
