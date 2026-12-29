/**
 * The web build under Jest (jest.web.config.js): the real app rendered by
 * react-native-web into jsdom, with the smoke suite's fake server. Use it from
 * `*.web.test.tsx` files: `import '../__testutils__/web-mocks'` first, then these.
 */
import path from 'path';
import { act, render, type RenderResult } from '@testing-library/react';
import { ExpoRoot } from 'expo-router/build/ExpoRoot';
import { store } from 'expo-router/build/global-state/router-store';
import { getMockContext } from 'expo-router/build/testing-library/mock-config';
import { queryClient } from '@/api/query-client';
import { __resetClosedNotesForTests } from '@/features/shared/closed-notes';
import { __resetWakeForTests } from '@/api/wake';
import { outbox } from '@/sync';
import { markReachable } from '@/sync/connection';
import { setServerMode } from './server';

export { setUp } from './app';

const appContext = getMockContext(path.resolve(__dirname, '../../app'));

/** Phone, tablet portrait, tablet landscape, desktop, wide desktop (web-build/PLAN.md). */
export const WIDTHS = { phone: 390, tablet: 768, laptop: 1024, desktop: 1440, wide: 1920 } as const;

/** Sets the browser window's size, as react-native-web reads it, and tells the page. */
export function setWindowSize(width: number, height = 900): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { value: width, configurable: true });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: height, configurable: true });
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true, writable: true });
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true, writable: true });
  window.dispatchEvent(new Event('resize'));
}

let mounted: RenderResult | null = null;

/** Lets pending loads, effects and navigation finish. */
export async function settle(ms = 30): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  }
}

/** Opens the web app at `url` in a window `width` wide. */
export async function openWeb(url: string, width: number = WIDTHS.desktop): Promise<RenderResult> {
  setWindowSize(width);
  mounted = render(<ExpoRoot context={appContext} location={url} />);
  await settle();
  return mounted;
}

/** Resizes the window of the open app and lets it re-lay out. */
export async function resizeTo(width: number): Promise<void> {
  await act(async () => setWindowSize(width));
  await settle();
}

/** The pathname the router shows, groups left out. */
export function pathname(): string {
  return store.getRouteInfo().pathname;
}

export async function tearDownWeb(): Promise<void> {
  setServerMode('closed');
  await queryClient.cancelQueries();
  if (mounted) await act(async () => mounted?.unmount());
  mounted = null;
  __resetWakeForTests({ answeredAt: Date.now() });
  queryClient.clear();
  outbox.clear();
  markReachable();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = '';
  __resetClosedNotesForTests();
}
