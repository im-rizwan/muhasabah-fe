import type { AxiosAdapter } from 'axios';
import { __setAdapterForTests } from '@/api/client';
import { __resetWakeForTests } from '@/api/wake';
import { welcomeFlag } from '@/services/flags';
import { lastActiveStore, sessionUserStore, tokenStore } from '@/services/tokens';
import { markReachable, markUnreachable } from '@/sync/connection';
import { World, WORLDS, type WorldKind } from './world';
import { setServerMode, smokeAdapter, SMOKE_DAY, SMOKE_NEW_USER, SMOKE_USER, type ServerMode } from '@/smoke/__testutils__/server';

/**
 * How the test copy is set up, from the address's query string, kept for the
 * rest of the tab so in-app navigation keeps it:
 *
 *   ?data=rich|long|fresh|returning            a working account (world.ts): writes are saved, in this page only
 *   ?data=typical|empty|error|offline|waking   how the smoke suite's fake server answers
 *   ?at=05:50&day=2026-12-18                   the time and day it is (default 14:00 on Monday 14 December 2026)
 *   ?account=signedIn|signedOut|new            who is signed in (new = onboarding)
 *   ?theme=light|dark                          the colour scheme
 *   ?motion=reduce                             reduced motion
 *   ?welcome=1                                 show the welcome screens when signed out
 *   ?reset=1                                   forget everything saved in this tab
 */
interface DemoState {
  data: ServerMode | WorldKind;
  at: string;
  day: string;
  account: 'signedIn' | 'signedOut' | 'new';
  theme: 'light' | 'dark' | null;
  motion: 'reduce' | null;
  welcome: boolean;
}

const KEY = 'muhasabah.demo';
const MODES: readonly ServerMode[] = ['typical', 'empty', 'error', 'offline', 'waking'];
const DATA: readonly DemoState['data'][] = [...WORLDS, ...MODES];
const isWorld = (data: DemoState['data']): data is WorldKind => (WORLDS as readonly string[]).includes(data);
const ACCOUNTS = ['signedIn', 'signedOut', 'new'] as const;

function readState(): DemoState {
  const params = new URLSearchParams(window.location.search);
  if (params.get('reset') === '1') {
    window.localStorage.clear();
    window.sessionStorage.clear();
  }
  let saved: Partial<DemoState> = {};
  try {
    saved = JSON.parse(window.sessionStorage.getItem(KEY) ?? '{}') as Partial<DemoState>;
  } catch {
    saved = {};
  }
  const data = params.get('data') as DemoState['data'] | null;
  const account = params.get('account') as DemoState['account'] | null;
  const theme = params.get('theme');
  const state: DemoState = {
    data: data && DATA.includes(data) ? data : (saved.data ?? 'rich'),
    at: /^\d\d:\d\d$/.test(params.get('at') ?? '') ? params.get('at')! : (saved.at ?? '14:00'),
    day: /^\d{4}-\d\d-\d\d$/.test(params.get('day') ?? '') ? params.get('day')! : (saved.day ?? SMOKE_DAY),
    account: account && (ACCOUNTS as readonly string[]).includes(account) ? account : (saved.account ?? 'signedIn'),
    theme: theme === 'light' || theme === 'dark' ? theme : (saved.theme ?? null),
    motion: params.get('motion') === 'reduce' ? 'reduce' : params.get('motion') === 'normal' ? null : (saved.motion ?? null),
    welcome: params.has('welcome') ? params.get('welcome') === '1' : (saved.welcome ?? false),
  };
  window.sessionStorage.setItem(KEY, JSON.stringify(state));
  return state;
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

/** Answers the page's colour scheme and reduced motion questions as the test asks. */
function pinMedia(state: DemoState): void {
  const real = window.matchMedia.bind(window);
  window.matchMedia = (query: string) => {
    const answer = real(query);
    let matches: boolean | null = null;
    if (state.theme && query.includes('prefers-color-scheme')) matches = query.includes(state.theme);
    if (state.motion && query.includes('prefers-reduced-motion')) matches = query.includes('reduce');
    if (matches === null) return answer;
    return { ...answer, matches, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} } as MediaQueryList;
  };
}

/** ?debug=1: errors and warnings are written on the page too, for checking from a browser without a console. */
function showErrorsOnPage(): void {
  const box = document.createElement('pre');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;left:0;bottom:0;z-index:99999;max-height:40vh;overflow:auto;margin:0;padding:8px;font:11px/14px monospace;background:#fff;color:#a3402c;white-space:pre-wrap;max-width:100vw;';
  const add = (kind: string, args: unknown[]) => {
    if (!box.isConnected) document.body.appendChild(box);
    // Plain words first (React's "occurred in the <X> component"), then each error's message and stack
    const words = args.filter((a) => !(a instanceof Error)).map(String).join(' ');
    const errors = args.filter((a): a is Error => a instanceof Error).map((a) => `${a.message}\n${a.stack ?? ''}`).join('\n');
    box.textContent = `${box.textContent ?? ''}[${kind}] ${words.slice(0, 2000)}\n${errors.slice(0, 1000)}\n`;
  };
  for (const kind of ['error', 'warn'] as const) {
    const real = console[kind].bind(console);
    console[kind] = (...args: unknown[]) => {
      add(kind, args);
      real(...args);
    };
  }
  window.addEventListener('error', (e) => add('uncaught', [e.error ?? e.message]));
  // A style array that reaches the DOM makes the browser throw without naming the element: name it here
  const owners = new WeakMap<CSSStyleDeclaration, Element>();
  for (const proto of [HTMLElement.prototype, SVGElement.prototype]) {
    const desc = Object.getOwnPropertyDescriptor(proto, 'style');
    if (!desc?.get) continue;
    const get = desc.get;
    Object.defineProperty(proto, 'style', {
      ...desc,
      get(this: Element) {
        const style = get.call(this) as CSSStyleDeclaration;
        owners.set(style, this);
        return style;
      },
    });
  }
  for (let i = 0; i < 4; i++) {
    Object.defineProperty(CSSStyleDeclaration.prototype, String(i), {
      configurable: true,
      set(this: CSSStyleDeclaration, value: unknown) {
        const el = owners.get(this);
        add('style-array', [`index ${i} = ${JSON.stringify(value)?.slice(0, 300)} on <${el?.tagName}> ${el?.outerHTML.slice(0, 700)}`]);
        throw new TypeError('style array on a DOM element');
      },
    });
  }
  window.addEventListener('unhandledrejection', (e) => add('rejection', [e.reason]));
}

/** Sets the test copy up. Called only from the hook that scripts/build-web-demo.mjs writes. */
export function installDemo(): void {
  const state = readState();
  if (new URLSearchParams(window.location.search).get('debug') === '1') showErrorsOnPage();
  pinClock(state);
  pinMedia(state);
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
  document.title = 'Muhasabah (test copy)';

  if (!state.welcome) void welcomeFlag.markSeen();
  if (state.account === 'signedOut') {
    void tokenStore.clear();
    return;
  }
  void tokenStore.set({ accessToken: 'access-demo', refreshToken: 'refresh-demo' });
  void sessionUserStore.set(state.account === 'new' ? SMOKE_NEW_USER : SMOKE_USER);
  void lastActiveStore.set(Date.now());
}
