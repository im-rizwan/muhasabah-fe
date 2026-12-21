import '@/smoke/__testutils__/web-mocks';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { toast, ToastHost } from '@/components/ui/Toast';
import { ThemeProvider } from '@/theme';

/** web-build/PLAN.md D: a toast is a status, and waits while the pointer is over it. */
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  act(() => toast.hide());
  jest.useRealTimers();
});

const host = () =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 1440, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider>
        <ToastHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );

const flush = async (ms: number) => {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    jest.advanceTimersByTime(ms);
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
};

it('is a status that stays while hovered, then gets its full time again', async () => {
  host();
  act(() => toast.show({ message: 'Asr logged', action: 'Undo' }));
  await flush(0);
  const status = screen.getByRole('status');
  expect(status.textContent).toContain('Asr logged');
  fireEvent.pointerEnter(status);
  await flush(20000);
  expect(screen.queryByText('Asr logged')).not.toBeNull();
  fireEvent.pointerLeave(status);
  // react-native-web always reports a screen reader, so the web's toasts take the longer 10 seconds
  await flush(9000);
  expect(screen.queryByText('Asr logged')).not.toBeNull();
  await flush(1500);
  expect(screen.queryByText('Asr logged')).toBeNull();
});

it('leaves by itself after 10 seconds when nobody hovers it', async () => {
  host();
  act(() => toast.show({ message: 'Fajr logged' }));
  await flush(0);
  await flush(9900);
  expect(screen.queryByText('Fajr logged')).not.toBeNull();
  await flush(200);
  expect(screen.queryByText('Fajr logged')).toBeNull();
});

it('forgets a hover when the toast leaves another way, so the next one still goes', async () => {
  host();
  act(() => toast.show({ message: 'Asr logged', action: 'Undo' }));
  await flush(0);
  fireEvent.pointerEnter(screen.getByRole('status'));
  act(() => toast.hide());
  await flush(0);
  act(() => toast.show({ message: 'Maghrib logged' }));
  await flush(0);
  await flush(10100);
  expect(screen.queryByText('Maghrib logged')).toBeNull();
});

it('stays while the pointer is still over it after its action loses focus', async () => {
  host();
  act(() => toast.show({ message: 'Isha logged', action: 'Undo' }));
  await flush(0);
  fireEvent.pointerEnter(screen.getByRole('status'));
  const undo = screen.getByText('Undo');
  fireEvent.focus(undo);
  fireEvent.blur(undo);
  await flush(20000);
  expect(screen.queryByText('Isha logged')).not.toBeNull();
});
