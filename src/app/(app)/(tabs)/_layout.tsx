import { Tabs } from 'expo-router';
import { FloatingTabBar } from '@/components/layout/FloatingTabBar';
import { SystemTabs } from '@/components/layout/SystemTabs';
import { useTabBarInset } from '@/components/layout/tab-bar-inset';
import { tabMotion } from '@/components/layout/tab-motion';
import { TABS } from '@/components/layout/tabs';
import { useToastAnchorOnFocus } from '@/components/layout/toast-anchor';
import { QuickSheet } from '@/features/quick/QuickSheet';
import { useCountAhead } from '@/features/rhythm/ahead';
import { useTheme } from '@/theme';
import { usesSystemGlass } from '@/theme/system-glass';

/**
 * iPhone on iOS 26 or later uses Apple's own tab bar, which carries the system
 * Liquid Glass material (SystemTabs). Everywhere else: the floating capsule.
 * Quick's sheet comes up over either.
 */
export default function TabsLayout() {
  useCountAhead();
  return (
    <>
      {usesSystemGlass() ? <SystemTabs /> : <FloatingTabsLayout />}
      <QuickSheet />
    </>
  );
}

/** The four tabs under the floating capsule (iPad, iOS before 26, Android). */
function FloatingTabsLayout() {
  const theme = useTheme();
  const inset = useTabBarInset();
  // Toasts sit just above the capsule on every tab screen
  useToastAnchorOnFocus(inset.toastBottom);
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.colors.canvas }, ...tabMotion(theme.reduceMotion) }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.id} name={tab.id} options={{ title: tab.label }} />
      ))}
    </Tabs>
  );
}
