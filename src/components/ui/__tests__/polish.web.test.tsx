import '@/smoke/__testutils__/web-mocks';
import { render, screen } from '@testing-library/react';
import { tearDownWeb } from '@/smoke/__testutils__/web';
import { ThemeProvider } from '@/theme';
import { DayArc } from '../DayArc';
import { Dots } from '../Dots';

/** Final web polish (web-build/PLAN.md, D3): welcome dots on a card, the day arc's width cap. */
afterEach(async () => {
  await tearDownWeb();
});

function dotColours(): string[] {
  const row = screen.getByRole('img', { name: 'Page 1 of 3' });
  return Array.from(row.children).map((d) => getComputedStyle(d as Element).backgroundColor);
}

test('resting dots on a card take a stronger colour than on the canvas', () => {
  const { unmount } = render(
    <ThemeProvider>
      <Dots count={3} current={0} label="Page 1 of 3" />
    </ThemeProvider>,
  );
  const plain = dotColours();
  unmount();
  render(
    <ThemeProvider>
      <Dots count={3} current={0} label="Page 1 of 3" onCard />
    </ThemeProvider>,
  );
  const onCard = dotColours();
  // The current dot is the accent either way; the resting ones change.
  expect(onCard[0]).toBe(plain[0]);
  expect(onCard[1]).not.toBe(plain[1]);
  expect(onCard[1]).toBe('rgba(138, 130, 117, 0.45)');
  expect(onCard[2]).toBe(onCard[1]);
});

test('the day arc stops growing at 480px and sits centred', () => {
  render(
    <ThemeProvider>
      <DayArc
        prayers={[
          { name: 'Fajr', status: 'prayed', at: 0 },
          { name: 'Dhuhr', status: 'open', at: 0.5 },
          { name: 'Isha', status: 'upcoming', at: 1 },
        ]}
        now={0.6}
        caption="Next"
        title="Isha at 19:32"
      />
    </ThemeProvider>,
  );
  const arc = getComputedStyle(screen.getByRole('img', { name: /Isha at 19:32/ }));
  expect(arc.width).toBe('100%');
  expect(arc.maxWidth).toBe('480px');
  expect(arc.alignSelf).toBe('center');
});
