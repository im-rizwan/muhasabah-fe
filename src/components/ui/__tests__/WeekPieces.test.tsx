import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { WeekPieces, weekPieces } from '../WeekPieces';

it('has a piece for each day asked, and one more for each day done past that', () => {
  expect(weekPieces(0, 3)).toEqual([false, false, false]);
  expect(weekPieces(2, 3)).toEqual([true, true, false]);
  expect(weekPieces(4, 3)).toEqual([true, true, true, true]);
  // A week too short to ask any
  expect(weekPieces(1, 0)).toEqual([true]);
  expect(weekPieces(9, 3)).toHaveLength(7);
});

it('is a picture of words said beside it, so a screen reader passes it by', async () => {
  await render(<ThemeProvider><WeekPieces done={2} of={3} label="this week" /></ThemeProvider>);
  expect(screen.queryByText('this week')).toBeNull();
  expect(screen.getByText('this week', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getAllByTestId('week-piece-done', { includeHiddenElements: true })).toHaveLength(2);
});
