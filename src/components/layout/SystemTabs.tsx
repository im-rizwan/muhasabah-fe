import { Icon, Label, NativeTabs, type NativeTabTriggerProps } from 'expo-router/unstable-native-tabs';
import { useTheme } from '@/theme';
import { TABS, TAB_TEMPLATE_ICONS } from './tabs';

/**
 * TabScreen already pads its content by the safe area, on every platform. Left
 * alone, react-native-screens also has iOS add the same insets to each tab's
 * first scroll view, so the page starts one status bar too low. The option goes
 * through to its tab screen; expo-router's types don't list it.
 */
const OWN_INSETS = { overrideScrollViewContentInsetAdjustmentBehavior: false } as NativeTabTriggerProps['options'];

/**
 * Apple's own tab bar, used on iPhone with iOS 26 or later (usesSystemGlass),
 * so the bar carries the system Liquid Glass material by itself. Same tabs,
 * order, labels and line icons as the capsule; the selected tab is tinted
 * accent; labels stay visible (the bar never minimises); no badges. A press on
 * the open tab returns its stack to the top and scrolls to the top, as the
 * system does. Content leaves room for the bar from the safe area (TabStack).
 */
export function SystemTabs() {
  const theme = useTheme();
  return (
    <NativeTabs tintColor={theme.colors.accent} minimizeBehavior="never">
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.id} name={tab.id} options={OWN_INSETS}>
          <Icon src={TAB_TEMPLATE_ICONS[tab.icon]} />
          <Label>{tab.label}</Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
