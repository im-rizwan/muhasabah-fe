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
