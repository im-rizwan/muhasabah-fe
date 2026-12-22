import '@/smoke/__testutils__/web-mocks';
import { act, render, screen } from '@testing-library/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setWindowSize } from '@/smoke/__testutils__/web';
import { ThemeProvider } from '@/theme';
import { toast, ToastHost } from '../Toast';

/** Toast README, Platforms: on the web, bottom start, 24px from the edges, never over the side menu; centred at the page's margins on phones. */
function hostOf(message: string): HTMLElement {
  let node: HTMLElement | null = screen.getByText(message);
  // the host is the absolutely placed box around the toast
  while (node && getComputedStyle(node).position !== 'absolute') node = node.parentElement;
  if (!node) throw new Error('no toast host');
  return node;
}

afterEach(() => act(() => toast.hide()));

it.each([
  // the menu (240) or the rail (88), then 24
  [1440, '264px', '24px'],
  [768, '112px', '24px'],
  [390, '16px', '16px'],
])('sits at the foot of the content at %ipx', async (width, left, right) => {
  setWindowSize(width);
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider>
        <ToastHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );
  act(() => toast.show({ message: 'Dhuhr logged as prayed' }));
  const host = hostOf('Dhuhr logged as prayed');
  expect(host.style.left).toBe(left);
  expect(host.style.right).toBe(right);
  expect(host.style.bottom).toBe('24px');
});
