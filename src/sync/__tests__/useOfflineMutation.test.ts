import { act, renderHook } from '@testing-library/react-native';
import { useToastStore } from '@/components/ui/Toast';
import { markReachable, markUnreachable } from '../connection';
import { outbox } from '../engine';
import { defineOfflineMutation } from '../registry';
import { confirmToast, offlineMessage, useOfflineMutation } from '../useOfflineMutation';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

it('adds the design’s offline note to a confirmation once', () => {
  expect(offlineMessage('Dhuhr logged')).toBe('Dhuhr logged · saved on this device, will sync');
  expect(offlineMessage('Dhuhr logged · saved on this device, will sync')).toBe('Dhuhr logged · saved on this device, will sync');
});

it('draws the offline toast as the design does: check, short subject, no Undo', () => {
  const onAction = jest.fn();
  const t = { message: '“Call Nani about Sunday” marked done', offline: 'Task marked done', action: 'Undo', onAction };
  expect(confirmToast(t, true)).toEqual({ message: '“Call Nani about Sunday” marked done', action: 'Undo', onAction });
  expect(confirmToast(t, false)).toEqual({ message: 'Task marked done · saved on this device, will sync', icon: 'check' });
  expect(confirmToast({ message: 'Witr logged', action: 'Undo', onAction }, false)).toEqual({
    message: 'Witr logged · saved on this device, will sync',
    icon: 'check',
  });
});

describe('useOfflineMutation', () => {
  const remove = defineOfflineMutation<{ id: string }>({
    key: 'test.hook.delete',
    request: ({ id }) => ({ method: 'DELETE', path: `/tracking/prayers/daily/${id}` }),
  });

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    outbox.clear();
    markReachable();
    jest.useRealTimers();
  });

  it('queues the write and says it was saved on the device while offline', async () => {
    markUnreachable();
    const { result } = await renderHook(() => useOfflineMutation(remove));
    await act(async () => {
      result.current.mutate({ id: 'a' }, { toast: { message: 'Asr cleared', action: 'Undo' } });
    });
    expect(outbox.pendingCount).toBe(1);
    expect(outbox.entries[0]).toMatchObject({ method: 'DELETE', path: '/tracking/prayers/daily/a' });
    // A delete keeps its Undo offline: there's no entry left to undo from
    expect(useToastStore.getState().current).toMatchObject({ message: 'Asr cleared · saved on this device, will sync', action: 'Undo' });
  });

  it('confirms a log offline with the check, the short subject and no Undo', async () => {
    const log = defineOfflineMutation<{ name: string }>({
      key: 'test.hook.create',
      request: ({ name }) => ({ method: 'POST', path: '/tracking/prayers/other', body: { name } }),
    });
    markUnreachable();
    const { result } = await renderHook(() => useOfflineMutation(log));
    await act(async () => {
      result.current.mutate({ name: 'Witr' }, { toast: { message: 'Witr logged, 3 rakahs', offline: 'Witr logged', action: 'Undo', onAction: jest.fn() } });
    });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Witr logged · saved on this device, will sync', icon: 'check' });
    expect(useToastStore.getState().current?.action).toBeUndefined();
  });

  it('shows the plain confirmation while online', async () => {
    const { result } = await renderHook(() => useOfflineMutation(remove));
    await act(async () => {
      result.current.mutate({ id: 'b' }, { toast: { message: 'Asr cleared' } });
    });
    expect(useToastStore.getState().current?.message).toBe('Asr cleared');
  });
});
