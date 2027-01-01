/**
 * Wednesday 16 December 2026, noon: for a test of a page that goes by weeks and months, and so says something else
 * on their first and last days. Import it before anything that asks what day it is. Only the date stands still;
 * timers run for real.
 */
export const midMonth = () =>
  jest.useFakeTimers({
    now: new Date(2026, 11, 16, 12, 0),
    advanceTimers: true,
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'],
  });
midMonth();
