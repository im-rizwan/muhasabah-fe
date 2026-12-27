import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { useInFront, useReturns } from '../useInFront';

it('is false in the background only, and true again on coming back', async () => {
  let tell: (state: AppStateStatus) => void = () => undefined;
  const remove = jest.fn();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    tell = listener as typeof tell;
    return { remove } as never;
  });
  const { result, unmount } = await renderHook(() => useInFront());
  expect(result.current).toBe(true);
  // A sheet of the phone's own drawn over it: still on the screen
  await act(async () => tell('inactive'));
  expect(result.current).toBe(true);
  await act(async () => tell('background'));
  expect(result.current).toBe(false);
  await act(async () => tell('active'));
  expect(result.current).toBe(true);
  await unmount();
  expect(remove).toHaveBeenCalled();
});

it('counts the returns, not the sheets drawn over it', async () => {
  let tell: (state: AppStateStatus) => void = () => undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    tell = listener as typeof tell;
    return { remove: jest.fn() } as never;
  });
  const { result } = await renderHook(() => useReturns());
  await act(async () => tell('inactive'));
  await act(async () => tell('active'));
  expect(result.current).toBe(0);
  await act(async () => tell('background'));
  await act(async () => tell('active'));
  expect(result.current).toBe(1);
});
