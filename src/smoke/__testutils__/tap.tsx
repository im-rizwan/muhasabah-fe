import { act, fireEvent, isHiddenFromAccessibility, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { TestInstance } from 'test-renderer';
import { openApp, pathname, settle, setUp, tearDown, useSmokeClock } from './app';
import { guardConsole, loggedProblems } from './guard';
import { expectColoursToFollow } from './scheme';
import { unanswered } from './server';

const CRASHED = 'Something went wrong on this screen';
const TAB_PATHS = ['/today', '/plan', '/worship', '/growth', '/rhythm'];

/** Everything on screen a finger can press: Pressable, buttons, rows, links (host views with a press handler). */
function pressables(): TestInstance[] {
  return screen.container
    .queryAll((n) => typeof n.type === 'string' && (typeof n.props.onClick === 'function' || typeof n.props.onResponderRelease === 'function' || (n.type === 'Text' && typeof n.props.onPress === 'function')))
    .filter((n) => !isHiddenFromAccessibility(n));
}

function labelOf(n: TestInstance): string {
  if (n.props.accessibilityLabel) return String(n.props.accessibilityLabel);
  const texts: string[] = [];
  const walk = (x: unknown) => {
    if (typeof x === 'string') texts.push(x);
    else (x as TestInstance | null)?.children?.forEach(walk);
  };
  walk(n);
  return texts.join(' ').slice(0, 60) || `(${n.props.accessibilityRole ?? n.type})`;
}

function visibleText(): string[] {
  const texts: string[] = [];
  const walk = (x: unknown) => {
    if (typeof x === 'string') texts.push(x);
    else if (x && typeof x === 'object' && !isHiddenFromAccessibility(x as TestInstance)) (x as TestInstance).children?.forEach(walk);
  };
  walk(screen.container);
  return texts;
}

/** The pressables' labels once the screen stops changing: nothing busy (a check under way), no load still landing. */
async function steadyLabels(): Promise<string[]> {
  let last = '';
  for (let i = 0; i < 60; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
    const now = pressables();
    const key = now.map(labelOf).join('|');
    if (key === last && !now.some((n) => n.props.accessibilityState?.busy)) return now.map(labelOf);
    last = key;
  }
  return pressables().map(labelOf);
}

/**
 * The "tap everything" pass: opens `url` (signed in, typical account) and
 * presses every pressable on it, one at a time. After each press nothing may
 * be logged or crash; a press that opens another screen must show it with
 * words of its own, and Back must return to `url` showing `title` again. A
 * press that changes the screen in place (a sheet, a toggle, a write) gets a
 * fresh copy of `url` before the next press.
 */
export function tapEverything(screens: { url: string; title: string }[]): void {
  beforeEach(useSmokeClock);
  afterEach(async () => {
    await tearDown();
    jest.useRealTimers();
  });
  // After tearDown, so anything logged while the screen unmounts is checked too
  guardConsole();

  for (const { url, title } of screens) {
    it(`presses everything on ${url}`, async () => {
      const home = url.split('?')[0];
      const fresh = async () => {
        await tearDown();
        await setUp();
        await openApp(url);
        await screen.findAllByText(title);
        return steadyLabels();
      };
      const labels = await fresh();
      expect(labels.length).toBeGreaterThan(0);
      const visited: string[] = [];
      let dirty = false;

      for (let i = 0; i < labels.length; i++) {
        if (dirty) await fresh();
        dirty = false;
        const target = pressables()[i];
        // The screen draws the same pressables each time it opens
        expect(target && labelOf(target)).toBe(labels[i]);
        const before = loggedProblems().length;
        await fireEvent.press(target!);
        await settle();
        const where = `pressing "${labels[i]}" on ${url}`;
        if (loggedProblems().length > before) throw new Error(`${where} logged:\n${loggedProblems().slice(before).join('\n')}`);
        expect([where, screen.queryByText(CRASHED)]).toEqual([where, null]);
        expect([where, unanswered]).toEqual([where, []]);

        const now = pathname();
        if (now === home) {
          // A form, a menu or a changed control: its colours follow the phone's too
          await expectColoursToFollow(where);
          dirty = true;
          continue;
        }
        // Another screen opened: it shows words of its own
        visited.push(`${labels[i]} -> ${now}`);
        expect([where, visibleText().length]).not.toEqual([where, 0]);
        if (TAB_PATHS.includes(now) || !router.canGoBack()) {
          dirty = true;
          continue;
        }
        // Back returns here, as it was
        await act(async () => router.back());
        await settle();
        await waitFor(() => expect([where, pathname()]).toEqual([where, home]));
        expect((await screen.findAllByText(title)).length).toBeGreaterThan(0);
        dirty = labels.length !== pressables().length;
      }
      if (process.env.SMOKE_VERBOSE) process.stdout.write(`\n${url}: ${labels.length} presses\n  ${visited.join('\n  ')}\n`);
    }, 120_000);
  }
}
