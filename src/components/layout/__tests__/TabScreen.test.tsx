import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { size, ThemeProvider } from '@/theme';
import { TabScreen } from '../TabScreen';

jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const Providers = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <ThemeProvider override="light">{children}</ThemeProvider>
  </SafeAreaProvider>
);

const titleRowStyle = () => StyleSheet.flatten(screen.getByTestId('tab-screen-title-row').props.style);

describe('TabScreen', () => {
  it('draws Today’s title row with no minimum height (TD-Today: as high as title-1 and the profile button)', async () => {
    await render(
      <Providers>
        <TabScreen overline="Monday 14 December" title="As-salamu alaykum" />
      </Providers>
    );
    expect(screen.getByRole('header', { name: 'As-salamu alaykum' })).toBeTruthy();
    expect(titleRowStyle().minHeight).toBeUndefined();
  });

  it('holds the title row a target high where the design draws it (Worship, Growth, Rhythm)', async () => {
    await render(
      <Providers>
        <TabScreen title="Worship" gap={6} titleMinHeight />
      </Providers>
    );
    expect(titleRowStyle().minHeight).toBe(size.targetMin);
    expect(size.targetMin).toBe(48);
  });
});
