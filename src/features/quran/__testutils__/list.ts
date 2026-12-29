import { act, screen } from '@testing-library/react-native';
import { indexOf, type VerseRef } from '@/quran/places';
import { unit, unitCount, type Mode, type Unit } from '../units';

/** How a phone would lay the reader's list out and scroll it, with every piece as tall as this. */
const TALL = 200;

const list = () => screen.getAllByTestId('verses').at(-1)!;
const numbers = (): number[] => screen.getAllByTestId(/^piece-/).map((p) => Number(p.props.testID.slice(6)));

/** What is laid out, from the top. */
export const pieces = (mode: Mode): Unit[] => numbers().map((at) => unit(mode, at));

/** Where the first piece in sight is kept, as a phone keeps it while more is added above. */
async function settle(top: number, window: number): Promise<void> {
  let before: number[] = [];
  let first = numbers()[Math.floor(top / TALL)]!;
  for (let tries = 0; tries < 60; tries++) {
    const now = numbers();
    if (String(now) === String(before)) return;
    before = now;
    first = Math.min(Math.max(first, now[0]!), now.at(-1)!);
    const { paddingTop = 0, paddingBottom = 0 } = list().props.contentContainerStyle;
    const height = now.length * TALL + paddingTop + paddingBottom;
    await act(async () => {
      list().props.onLayout({ nativeEvent: { layout: { height: window } } });
      for (const p of screen.getAllByTestId(/^piece-/)) p.props.onLayout({ nativeEvent: { layout: { height: TALL } } });
      list().props.onContentSizeChange(390, height);
      list().props.onScroll({ nativeEvent: { contentOffset: { y: (first - now[0]!) * TALL + paddingTop }, layoutMeasurement: { height: window }, contentSize: { height } } });
    });
  }
  throw new Error('It never came to rest');
}

/** The first layout, in a window this tall. */
export const layOut = (window: number) => settle(0, window);

/** Scrolls until `many` pieces from this verse on are exactly what is in sight. `under`: room at the foot that something else stands in. */
export async function see(ref: VerseRef, many = 1, under = 0): Promise<void> {
  const goal = Math.min(indexOf(ref), unitCount('verses') - 1);
  for (let tries = 0; tries < 700; tries++) {
    const now = numbers();
    if (now[0]! <= goal && goal + many - 1 <= now.at(-1)!) return settle((goal - now[0]!) * TALL, many * TALL + under);
    await settle(goal < now[0]! ? 0 : (now.length - 1) * TALL, many * TALL + under);
  }
  throw new Error('It never got there');
}
