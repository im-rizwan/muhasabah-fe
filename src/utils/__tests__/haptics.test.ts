import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { countHaptic } from '@/features/worship/ui/DhikrCounter';
import { haptics } from '../haptics';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const impact = Haptics.impactAsync as jest.Mock;
const selection = Haptics.selectionAsync as jest.Mock;
const realOS = Platform.OS;
const on = (os: typeof Platform.OS) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });

afterEach(() => {
  on(realOS);
  jest.clearAllMocks();
});

describe.each(['ios', 'android'] as const)('the dhikr counter on %s (flows/07)', (os) => {
  it('buzzes light on each count and stronger each time the circle is full', () => {
    on(os);
    countHaptic(1);
    countHaptic(32);
    expect(impact.mock.calls).toEqual([['light'], ['light']]);
    countHaptic(33);
    countHaptic(66);
    expect(impact.mock.calls.slice(2)).toEqual([['medium'], ['medium']]);
  });

  it('follows the number chosen: at 100 the 33rd is a count like any other', () => {
    on(os);
    countHaptic(33, 100);
    countHaptic(100, 100);
    expect(impact.mock.calls).toEqual([['light'], ['medium']]);
  });
});

it('keeps the counter silent on the web, which has no haptics', () => {
  on('web');
  countHaptic(33);
  haptics.count(false);
  expect(impact).not.toHaveBeenCalled();
});

it('keeps every other haptic iOS only', () => {
  on('android');
  haptics.light();
  haptics.selection();
  expect(impact).not.toHaveBeenCalled();
  expect(selection).not.toHaveBeenCalled();
  on('ios');
  haptics.light();
  haptics.selection();
  expect(impact).toHaveBeenCalledWith('light');
  expect(selection).toHaveBeenCalledTimes(1);
});
