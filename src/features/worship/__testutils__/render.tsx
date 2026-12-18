import type { ReactElement } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/query-client';
import { ThemeProvider } from '@/theme';
import { __resetDeviceCopiesForTests } from '../deviceCopy';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

/** Renders a Worship section with the app's own query cache (the one the outbox writes to), emptied first. */
export async function renderSection(ui: ReactElement) {
  queryClient.clear();
  return render(wrap(ui));
}

/** The providers a section needs, for `rerender`. */
export function wrap(ui: ReactElement) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider override="light">
        <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** A page of a /tracking list. */
export function page<T>(items: T[]) {
  return { items, total: items.length, page: 1, totalPages: 1, limit: 100 };
}

/** Empties the cache after a test (its garbage-collection timers would keep jest from exiting), and the lists kept on the device. */
export function clearCache() {
  queryClient.clear();
  __resetDeviceCopiesForTests();
}
