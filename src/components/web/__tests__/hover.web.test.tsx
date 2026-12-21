import '@/smoke/__testutils__/web-mocks';
import { renderHook } from '@testing-library/react';
import type { PressableStateCallbackType } from 'react-native';
import { isHovered, usePressFade } from '../hover';

/** web-build/PLAN.md C1: a mouse over a control shows its pressed tint, fading over 120ms. */
it('reads react-native-web’s hovered flag', () => {
  expect(isHovered({ pressed: false, hovered: true } as PressableStateCallbackType)).toBe(true);
  expect(isHovered({ pressed: false, hovered: false } as PressableStateCallbackType)).toBe(false);
  expect(isHovered({ pressed: true })).toBe(false);
});

it('fades colours over 120ms', () => {
  const { result } = renderHook(() => usePressFade());
  expect(result.current).toMatchObject({ transitionDuration: '120ms' });
  expect(String((result.current as Record<string, unknown>).transitionProperty)).toContain('background-color');
});
