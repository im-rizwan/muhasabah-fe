import { guardConsole, takeProblems } from '../__testutils__/guard';

/** The smoke suite's guard catches what it promises to (guard.ts). */
guardConsole();

it('catches console.error and console.warn', () => {
  console.error('Warning: Each child in a list should have a unique "key" prop.');
  console.warn('[sync] something odd');
  expect(takeProblems()).toEqual([
    'console.error: Warning: Each child in a list should have a unique "key" prop.',
    'console.warn: [sync] something odd',
  ]);
});
