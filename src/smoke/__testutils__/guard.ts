import { format } from 'util';

/**
 * Fails a test on anything that would show as a warning or a red box in
 * development, or go wrong silently in a release build: console.error and
 * console.warn (React's key warnings, contract mismatches, the
 * sync engine's warnings, a render error React logs).
 *
 * A promise rejection nobody handled, or an error thrown in a timer, already
 * fails the running test: jest-circus listens for both on the real process
 * (a listener here would sit on the sandbox's copy of `process` and never hear them).
 *
 * Known library noise is listed in KNOWN_NOISE, each with why it is not ours.
 */
const KNOWN_NOISE: { pattern: RegExp; why: string }[] = [
  {
    pattern: /^An update to %?.* inside a test was not wrapped in act\(/s,
    why: 'These tests run the app on real timers, so an answer or a timer can land between two waits of the test on a slow machine. It says how the test was timed, never that the app did something wrong.',
  },
];

const problems: string[] = [];

function collect(kind: 'error' | 'warn') {
  return (...args: unknown[]) => {
    const message = format(...args);
    if (KNOWN_NOISE.some((n) => n.pattern.test(message))) return;
    problems.push(`console.${kind}: ${message}`);
  };
}

/** Call once at the top of a test file. */
export function guardConsole(): void {
  beforeEach(() => {
    problems.length = 0;
    jest.spyOn(console, 'error').mockImplementation(collect('error'));
    jest.spyOn(console, 'warn').mockImplementation(collect('warn'));
  });
  afterEach(() => {
    const seen = problems.splice(0);
    if (seen.length) throw new Error(`The app logged ${seen.length} problem(s):\n\n${seen.join('\n\n')}`);
  });
}

/** What has been logged so far in this test. */
export function loggedProblems(): readonly string[] {
  return problems;
}

/** Takes what has been logged, so the test passes (only for the guard's own test). */
export function takeProblems(): string[] {
  return problems.splice(0);
}
