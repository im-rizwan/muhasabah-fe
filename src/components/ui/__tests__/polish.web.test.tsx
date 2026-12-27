import '@/smoke/__testutils__/web-mocks';
import { render, screen } from '@testing-library/react';
import { tearDownWeb } from '@/smoke/__testutils__/web';
import { ThemeProvider } from '@/theme';
import { Dots } from '../Dots';

/** Final web polish (web-build/PLAN.md, D3): the page dots. */
afterEach(async () => {
  await tearDownWeb();
});

function dotColours(): string[] {
  const row = screen.getByRole('img', { name: 'Page 1 of 3' });
  return Array.from(row.children).map((d) => getComputedStyle(d as Element).backgroundColor);
}

test('resting dots stand out from the page and from a card', () => {
  render(
    <ThemeProvider>
      <Dots count={3} current={0} label="Page 1 of 3" />
    </ThemeProvider>,
  );
  const dots = dotColours();
  expect(dots[1]).toBe('rgba(138, 130, 117, 0.45)');
  expect(dots[2]).toBe(dots[1]);
  expect(dots[0]).not.toBe(dots[1]);
});
