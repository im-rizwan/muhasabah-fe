import '@/smoke/__testutils__/web-mocks';
import { render, screen } from '@testing-library/react';
import { tearDownWeb } from '@/smoke/__testutils__/web';
import { ThemeProvider } from '@/theme';
import { DayArc } from '../DayArc';
import { Dots } from '../Dots';

/** Final web polish (web-build/PLAN.md, D3): the page dots, the day arc's width cap. */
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

test('the day arc stops growing at 360px and sits centred', () => {
  render(
    <ThemeProvider>
      <DayArc
        prayers={[
          { name: 'Fajr', status: 'prayed', at: 0 },
          { name: 'Dhuhr', status: 'open', at: 0.5 },
          { name: 'Isha', status: 'upcoming', at: 1 },
        ]}
        now={0.6}
        title="Isha at 19:32"
        note="in 1 h"
      />
    </ThemeProvider>,
  );
  const arc = getComputedStyle(screen.getByRole('img', { name: /Isha at 19:32, in 1 h/ }));
  expect(arc.width).toBe('100%');
  expect(arc.maxWidth).toBe('360px');
  expect(arc.alignSelf).toBe('center');
});
