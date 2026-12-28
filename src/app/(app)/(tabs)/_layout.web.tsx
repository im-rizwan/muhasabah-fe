import { Tabs } from 'expo-router';
import { FloatingTabBar } from '@/components/layout/FloatingTabBar';
import { useTabBarInset } from '@/components/layout/tab-bar-inset';
import { tabMotion } from '@/components/layout/tab-motion';
import { useToastAnchorOnFocus } from '@/components/layout/toast-anchor';
import { useBreakpoint } from '@/components/web/breakpoints';
import { TABS } from '@/components/layout/tabs';
import { QuickSheet } from '@/features/quick/QuickSheet';
import { useCountAhead } from '@/features/rhythm/ahead';
import { useTheme } from '@/theme';

/**
 * The four tabs on the web: the same routes as the phone. At phone width they
 * keep the phone's floating bar and Quick; wider windows have the side menu or
 * the rail instead (WebShell), with Growth and Find in it, so there's none here.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const phone = useBreakpoint() === 'compact';
  useCountAhead();
  useToastAnchorOnFocus(useTabBarInset().toastBottom);
  return (
    <>
      <Tabs
        tabBar={(props) => (phone ? <FloatingTabBar {...props} /> : null)}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.colors.canvas }, ...tabMotion(theme.reduceMotion) }}
      >
        {TABS.map((tab) => (
          <Tabs.Screen key={tab.id} name={tab.id} options={{ title: tab.label }} />
        ))}
      </Tabs>
      {phone ? <QuickSheet /> : null}
    </>
  );
}
