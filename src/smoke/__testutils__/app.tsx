import path from 'path';
import type { ComponentType } from 'react';
import { act, configure, fireEvent, render } from '@testing-library/react-native';
import { ExpoRoot } from 'expo-router/build/ExpoRoot';
import { store } from 'expo-router/build/global-state/router-store';
import { getMockContext } from 'expo-router/build/testing-library/mock-config';
import { __setAdapterForTests } from '@/api/client';
import { queryClient } from '@/api/query-client';
import { __resetWakeForTests } from '@/api/wake';
import { useToastStore } from '@/components/ui/Toast';
import { __resetClosedNotesForTests } from '@/features/shared/closed-notes';
import { carryEmail } from '@/features/auth/carried-email';
import { DEFAULTS, useReminderSettings } from '@/features/reminders/settings';
import { __resetRhythmCopiesForTests } from '@/features/rhythm/queries';
import { __resetConnectionCheckForTests } from '@/features/settings/connection';
import { __resetDeviceCopiesForTests } from '@/features/worship/deviceCopy';
import { welcomeFlag } from '@/services/flags';
import { someoneIsHere } from '@/services/personal';
import { lastActiveStore, sessionUserStore, tokenStore } from '@/services/tokens';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import type { User } from '@/api/types';
import { requests, setServerMode, smokeAdapter, SMOKE_USER, unanswered, type ServerMode } from './server';

/**
 * Renders the real app: the route files under src/app inside their real
 * layouts and providers (root layout, signed-in layout, tabs, stacks), via
 * expo-router's own ExpoRoot, with the fake server at the axios adapter.
 */
const appContext = getMockContext(path.resolve(__dirname, '../../app'));

// A slow CI machine can take over a second to draw a screen or answer a read, the library's own limit
configure({ asyncUtilTimeout: 5000 });

/** signedIn: a session in use; booting: a session kept on the device, checked at launch (Opening); signedOut: none. */
export type Account = 'signedIn' | 'booting' | 'signedOut';

/** Monday 14 December 2026, 14:00 (TD-Today's design day). Only Date is faked: timers run for real. */
export function useSmokeClock(): void {
  jest.useFakeTimers({
    now: new Date(2026, 11, 14, 14, 0),
    advanceTimers: true,
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'],
  });
}

/** Puts the device in a state: who is signed in, and how the server answers. */
export async function setUp({ account = 'signedIn', server = 'typical', user = SMOKE_USER }: { account?: Account; server?: ServerMode; user?: User } = {}): Promise<void> {
  __setAdapterForTests(smokeAdapter);
  setServerMode(server);
  requests.length = 0;
  unanswered.length = 0;
  queryClient.clear();
  // The one quiet retry after a failed load (query-client.ts) still happens, without its 1 s wait
  queryClient.setDefaultOptions({ ...queryClient.getDefaultOptions(), queries: { ...queryClient.getDefaultOptions().queries, retryDelay: 0 } });
  outbox.clear();
  // Typed on the screen before
  carryEmail('aisha@example.com');
  useReminderSettings.setState({ userId: null, settings: DEFAULTS });
  useToastStore.setState({ current: null } as never);
  // A cold server (waking) is one that hasn't answered this run
  __resetWakeForTests({ answeredAt: server === 'waking' ? null : Date.now() });
  if (server === 'offline') markUnreachable();
  else markReachable();
  await welcomeFlag.markSeen();
  if (account !== 'signedOut') {
    someoneIsHere();
    await tokenStore.set({ accessToken: 'access-smoke', refreshToken: 'refresh-smoke' });
    await sessionUserStore.set(user);
    await lastActiveStore.set(Date.now());
    useAuthStore.setState({
      status: account === 'booting' ? 'booting' : 'signedIn',
      user: account === 'booting' ? null : user,
      bootError: null,
      signedOutReason: null,
      sessionUnchecked: false,
      reauth: null,
    });
  } else {
    await tokenStore.clear();
    useAuthStore.setState({ status: 'signedOut', user: null, bootError: null, signedOutReason: null, sessionUnchecked: false, reauth: null });
  }
}

/** After each test: stop anything still running, so the next starts clean. */
export async function tearDown(): Promise<void> {
  setServerMode('closed');
  await act(async () => queryClient.cancelQueries());
  if (mounted) await act(async () => mounted?.unmount());
  mounted = null;
  setServerMode('closed');
  __resetWakeForTests({ answeredAt: Date.now() });
  queryClient.clear();
  outbox.clear();
  markReachable();
  // Nothing one test saved on the device reaches the next
  (jest.requireMock('@/services/kv-storage') as { __wipeForTests?: () => void }).__wipeForTests?.();
  __resetDeviceCopiesForTests();
  __resetRhythmCopiesForTests();
  __resetConnectionCheckForTests();
  __resetClosedNotesForTests();
}

let mounted: Awaited<ReturnType<typeof render>> | null = null;

/** Renders the app opened at `url`, and lets its first loads settle. */
export async function openApp(url: string) {
  const result = await render(<ExpoRoot context={appContext} location={url} />);
  mounted = result;
  await settle();
  return result;
}

/** Like openApp, with extra route files (e.g. a screen that throws), keyed like './(app)/boom.tsx'. */
export async function openAppWith(overrides: Record<string, ComponentType>, url: string) {
  const context = getMockContext({ appDir: path.resolve(__dirname, '../../app'), overrides });
  const result = await render(<ExpoRoot context={context} location={url} />);
  mounted = result;
  await settle();
  return result;
}

/** Lets pending loads, effects and navigation finish. */
export async function settle(ms = 30): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  }
}

/** The pathname the router shows, groups left out (e.g. "/today"). */
export function pathname(): string {
  return store.getRouteInfo().pathname;
}

/** Presses an element as a finger would, and lets what it starts settle. */
export async function press(element: Parameters<typeof fireEvent.press>[0]): Promise<void> {
  await fireEvent.press(element);
  await settle();
}

