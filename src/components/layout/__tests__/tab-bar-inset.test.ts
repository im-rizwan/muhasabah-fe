import { tabBarInset } from '../tab-bar-inset';

jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

it('matches the screen pictures on an iPhone with a home indicator', () => {
  // TD-Offline: capsule 28 from the bottom, toast 112, content padding 128
  expect(tabBarInset(34, 70, 'ios')).toEqual({ barBottom: 28, barHeight: 70, toastBottom: 112, bottom: 128 });
});

it('floats space-4 above the gesture area on Android', () => {
  const inset = tabBarInset(24, 70, 'android');
  expect(inset.barBottom).toBe(40);
  expect(inset.toastBottom).toBe(124);
});

it('keeps toasts and content clear of a taller capsule at large text sizes', () => {
  const inset = tabBarInset(34, 110, 'ios');
  expect(inset.toastBottom).toBeGreaterThanOrEqual(28 + 110);
  expect(inset.bottom).toBeGreaterThan(inset.toastBottom);
});

describe('the capsule (Android, iPad, iOS before 26)', () => {
  it('is what tabBarInset gives when glass is off, as before', () => {
    expect(tabBarInset(34, 70, 'ios', false)).toEqual({ barBottom: 28, barHeight: 70, toastBottom: 112, bottom: 128 });
    expect(tabBarInset(24, 70, 'android', false)).toEqual(tabBarInset(24, 70, 'android'));
  });
});

describe("Apple's tab bar (iPhone, iOS 26+)", () => {
  // Inside a tab, the safe area's bottom already includes the system bar (TabStack)
  it('puts toasts space-2 above the bar and clears them with content', () => {
    expect(tabBarInset(83, 70, 'ios', true)).toEqual({ barBottom: 0, barHeight: 0, toastBottom: 91, bottom: 107 });
  });
  it('ignores the capsule height, which the system bar does not have', () => {
    expect(tabBarInset(83, 110, 'ios', true)).toEqual(tabBarInset(83, 70, 'ios', true));
  });
});
