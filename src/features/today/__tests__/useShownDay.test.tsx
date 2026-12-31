import { act, renderHook } from '@testing-library/react-native';
import { useShownDay } from '../useShownDay';

let leave: (() => void) | undefined;
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => () => void) => {
    leave = effect();
  },
}));

const open = () => renderHook(({ today }: { today: string }) => useShownDay(today), { initialProps: { today: '2026-12-14' } });

it('is today when the app opens, and goes where it is sent', async () => {
  const { result } = await open();
  expect(result.current).toMatchObject({ day: '2026-12-14', isToday: true, name: 'Today', level: 0 });
  await act(async () => result.current.lookAt({ day: '2026-12-13' }));
  expect(result.current).toMatchObject({ day: '2026-12-13', isToday: false, name: 'Yesterday' });
  await act(async () => result.current.lookAt({ day: '2026-12-12' }));
  expect(result.current.name).toBe('Saturday 12 December');
});

it('stepping back to the weeks keeps the day until one is opened', async () => {
  const { result } = await open();
  await act(async () => result.current.lookAt({ day: '2026-12-13' }));
  await act(async () => result.current.lookAt({ level: 2 }));
  expect(result.current).toMatchObject({ day: '2026-12-13', level: 2 });
});

it('is today again on a new day, and after they were on another page', async () => {
  const { result, rerender } = await open();
  await act(async () => result.current.lookAt({ day: '2026-12-13', level: 1 }));
  await rerender({ today: '2026-12-15' });
  expect(result.current).toMatchObject({ day: '2026-12-15', isToday: true, level: 0 });
  await act(async () => result.current.lookAt({ day: '2026-12-14' }));
  await act(async () => leave!());
  expect(result.current).toMatchObject({ day: '2026-12-15', isToday: true });
});
