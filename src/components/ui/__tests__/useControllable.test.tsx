import { act, renderHook } from '@testing-library/react-native';
import { useControllable } from '../useControllable';

describe('useControllable', () => {
  it('keeps its own value when uncontrolled and reports each change', async () => {
    const onChange = jest.fn();
    const { result } = await renderHook(() => useControllable<number | undefined>(undefined, 2, onChange));
    expect(result.current[0]).toBe(2);
    await act(() => result.current[1](4));
    expect(result.current[0]).toBe(4);
    expect(onChange).toHaveBeenCalledWith(4);
  });

  it('treats undefined as uncontrolled by default', async () => {
    const { result, rerender } = await renderHook(({ v }: { v: number | undefined }) => useControllable(v, 1), {
      initialProps: { v: 3 as number | undefined },
    });
    expect(result.current[0]).toBe(3);
    await rerender({ v: undefined });
    expect(result.current[0]).toBe(1);
  });

  it('shows the parent’s undefined, not the last tap, when told it is controlled', async () => {
    const onChange = jest.fn();
    const { result, rerender } = await renderHook(
      ({ v }: { v: number | undefined }) => useControllable<number | undefined>(v, undefined, onChange, true),
      { initialProps: { v: undefined as number | undefined } }
    );
    await act(() => result.current[1](5));
    expect(onChange).toHaveBeenCalledWith(5);
    // The parent didn't take the tap: nothing stays chosen.
    expect(result.current[0]).toBeUndefined();
    await rerender({ v: 5 });
    expect(result.current[0]).toBe(5);
    await rerender({ v: undefined });
    expect(result.current[0]).toBeUndefined();
  });
});
