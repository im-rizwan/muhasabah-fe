import type { AxiosAdapter } from 'axios';
import { __setAdapterForTests } from '@/api/client';
import { __resetWakeForTests } from '@/api/wake';
import { welcomeFlag } from '@/services/flags';
import { lastActiveStore, sessionUserStore, tokenStore } from '@/services/tokens';
import { markReachable, markUnreachable } from '@/sync/connection';
import { World, WORLDS, type WorldKind } from './world';
import { setServerMode, smokeAdapter, SMOKE_DAY, SMOKE_NEW_USER, SMOKE_USER, type ServerMode } from '@/smoke/__testutils__/server';

/** How a test copy is set up, on the web (demo.ts) and in a phone preview build (demo-native.ts). */
export interface DemoState {
  data: ServerMode | WorldKind;
  at: string;
  day: string;
  account: 'signedIn' | 'signedOut' | 'new';
  welcome: boolean;
}

const MODES: readonly ServerMode[] = ['typical', 'empty', 'error', 'offline', 'waking'];
const DATA: readonly DemoState['data'][] = [...WORLDS, ...MODES];
const isWorld = (data: DemoState['data']): data is WorldKind => (WORLDS as readonly string[]).includes(data);
const ACCOUNTS = ['signedIn', 'signedOut', 'new'] as const;

/** The state an address asks for; what it leaves out comes from `saved`, then the defaults. */
export function stateFrom(params: { get(name: string): string | null }, saved: Partial<DemoState> = {}): DemoState {
  const data = params.get('data') as DemoState['data'] | null;
  const account = params.get('account') as DemoState['account'] | null;
  const at = params.get('at') ?? '';
  const day = params.get('day') ?? '';
  return {
    data: data && DATA.includes(data) ? data : (saved.data ?? 'rich'),
    at: /^\d\d:\d\d$/.test(at) ? at : (saved.at ?? '14:00'),
    day: /^\d{4}-\d\d-\d\d$/.test(day) ? day : (saved.day ?? SMOKE_DAY),
    account: account && (ACCOUNTS as readonly string[]).includes(account) ? account : (saved.account ?? 'signedIn'),
    welcome: params.get('welcome') !== null ? params.get('welcome') === '1' : (saved.welcome ?? false),
  };
}

/** The fake data is drawn for one day and time: the page's clock runs from there. */
function pinClock({ day, at }: DemoState): void {
  const RealDate = Date;
  const offset = new RealDate(`${day}T${at}:00`).getTime() - RealDate.now();
  class DemoDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(RealDate.now() + offset);
      else super(...(args as [string]));
    }
    static now(): number {
      return RealDate.now() + offset;
    }
  }
  globalThis.Date = DemoDate as DateConstructor;
}

/** Swaps the fake server in and signs the fake account in (or out). Runs before the app reads anything. */
export function applyDemo(state: DemoState): void {
  pinClock(state);
  // A new account (onboarding) is the same fake server with an account that has no details yet
  const world = isWorld(state.data) ? new World(state.data, state.day, state.account === 'new' ? SMOKE_NEW_USER : SMOKE_USER) : null;
  const adapter: AxiosAdapter = world
    ? world.adapter
    : state.account === 'new'
      ? async (config) => {
          const url = String(config.url ?? '');
          if ((url === '/users/profile' || url === '/auth/session') && state.data === 'typical') {
            return { status: 200, statusText: '', data: { success: true, data: SMOKE_NEW_USER }, headers: { 'content-type': 'application/json' }, config };
          }
          if (url === '/users/onboarding/status' && state.data === 'typical') {
            return { status: 200, statusText: '', data: { success: true, data: { isOnboarded: false } }, headers: { 'content-type': 'application/json' }, config };
          }
          return smokeAdapter(config);
        }
      : smokeAdapter;
  __setAdapterForTests(adapter);
  setServerMode(isWorld(state.data) ? 'typical' : state.data);
  __resetWakeForTests({ answeredAt: state.data === 'waking' ? null : Date.now() });
  if (state.data === 'offline') markUnreachable();
  else markReachable();

  if (!state.welcome) void welcomeFlag.markSeen();
  if (state.account === 'signedOut') {
    void tokenStore.clear();
    return;
  }
  void tokenStore.set({ accessToken: 'access-demo', refreshToken: 'refresh-demo' });
  void sessionUserStore.set(state.account === 'new' ? SMOKE_NEW_USER : SMOKE_USER);
  void lastActiveStore.set(Date.now());
}
