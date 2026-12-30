import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable } from 'react-native';
import type { DayPiece } from '../day-pieces';
import { currentToast, renderScreen, resetScreenState } from '../test-utils';
import { sweptWords, useSwept } from '../useSwept';

jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const base = { state: 'open', amount: 0, words: '', action: null, options: null, at: 0, paints: true, moves: false, onPress: () => undefined, onOpen: () => undefined, stops: [{ part: 0, words: '' }, { part: 1, words: '' }] } as const;
const undone = jest.fn();
const thing = (name: string) => ({ ...base, id: name, name, prayer: false, to: jest.fn(() => () => undone(name)), answer: null, on: null }) as unknown as DayPiece & { to: jest.Mock };
const prayer = (id: string, name = id, on = '2026-12-14') => ({ ...base, id, name, prayer: true, to: null, answer: jest.fn(() => () => undone(name)), on }) as unknown as DayPiece & { answer: jest.Mock };

let now: DayPiece[] = [];
let again: () => void = () => undefined;
function Day({ all }: { all: DayPiece[] }) {
  const [, set] = useState(0);
  again = () => set((n) => n + 1);
  const { several, sheet } = useSwept(now);
  return (
    <>
      <Pressable testID="sweep" onPress={() => several(all)} />
      {sheet}
    </>
  );
}
const show = async (all: DayPiece[]) => {
  now = all;
  await renderScreen(<Day all={all} />);
  await act(async () => fireEvent.press(screen.getByTestId('sweep')));
};
const press = async (name: string | RegExp) => {
  await act(async () => fireEvent.press(screen.getByRole('button', { name })));
  await act(async () => new Promise((r) => setTimeout(r, 500)));
};
beforeEach(() => {
  undone.mockClear();
  resetScreenState();
});

it('things alone are done at once, and nothing is asked', async () => {
  const [walk, read] = [thing('Walk'), thing('Read')];
  await show([walk, read]);
  expect(walk.to).toHaveBeenCalledWith(1);
  expect(currentToast()?.message).toBe('2 things are done');
});

it('a prayer is logged by an answer and by nothing else', async () => {
  const [walk, asr] = [thing('Walk'), prayer('ASR', 'Asr')];
  await show([walk, asr]);
  expect(walk.to).toHaveBeenCalledTimes(1);
  expect(asr.answer).not.toHaveBeenCalled();
  await press('Not now');
  expect(asr.answer).not.toHaveBeenCalled();
  expect(currentToast()?.message).toBe('Walk is done. Asr isn’t logged');
});

it('one that was logged meanwhile from another phone stays as it is', async () => {
  const [zuhr, asr] = [prayer('ZUHR', 'Dhuhr'), prayer('ASR', 'Asr')];
  await show([zuhr, asr]);
  now = [{ ...zuhr, answer: null, state: 'done' }, asr];
  await act(async () => again());
  await press(/^Prayed$/);
  expect(zuhr.answer).not.toHaveBeenCalled();
  expect(asr.answer).toHaveBeenCalledWith('prayed');
});

it('asked before midnight and answered after it, a prayer is logged on its own day', async () => {
  const isha = prayer('ISHA', 'Isha');
  await show([isha]);
  // The bar has gone on to the new day, whose Isha is another one
  const next = { ...prayer('ISHA', 'Isha', '2026-12-15'), answer: null, state: 'later' } as DayPiece;
  now = [next];
  await act(async () => again());
  await press(/^Prayed$/);
  expect(isha.answer).toHaveBeenCalledWith('prayed');
});

it('when it couldn’t be logged nothing says that it was', async () => {
  const asr = prayer('ASR', 'Asr');
  asr.answer.mockReturnValue(null);
  await show([asr]);
  await press(/^Prayed$/);
  expect(currentToast()?.message ?? '').not.toMatch(/logged as/);
});

it('says all of a sweep in one sentence', () => {
  const p = (name: string, status: 'prayed' | 'later' = 'prayed') => ({ name, status });
  const words = (n: number, logged: ReturnType<typeof p>[], left: string[] = []) => sweptWords({ things: { name: 'Walk', n }, logged, left });
  expect(words(1, [])).toBe('Walk is done');
  expect(words(0, [p('Dhuhr')])).toBe('Dhuhr logged as prayed');
  expect(words(0, [p('Dhuhr'), p('Asr', 'later')])).toBe('Dhuhr and Asr logged');
  expect(words(3, [p('Dhuhr'), p('Asr')])).toBe('3 things are done, and Dhuhr and Asr are logged');
  expect(words(3, [], ['Fajr', 'Dhuhr', 'Asr'])).toBe('3 things are done. Fajr, Dhuhr and Asr aren’t logged');
});
