import { Tabs } from 'expo-router';
import { FloatingTabBar } from '@/components/layout/FloatingTabBar';
import { useTabBarInset } from '@/components/layout/tab-bar-inset';
import { tabMotion } from '@/components/layout/tab-motion';
import { useToastAnchorOnFocus } from '@/components/layout/toast-anchor';
import { useBreakpoint } from '@/components/web/breakpoints';
import { useCountAhead } from '@/features/rhythm/ahead';
import { MAIN_DESTINATIONS } from '@/features/web/destinations';
import { useTheme } from '@/theme';

/**
 * The five tabs on the web: the same routes as the phone. At phone width they
 * keep the phone's floating bar; wider windows have the side menu or the rail
 * instead (WebShell), so there's none here.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const phone = useBreakpoint() === 'compact';
  useCountAhead();
  useToastAnchorOnFocus(useTabBarInset().toastBottom);
  return (
    <Tabs
      tabBar={(props) => (phone ? <FloatingTabBar {...props} /> : null)}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.colors.canvas }, ...tabMotion(theme.reduceMotion) }}
    >
      {MAIN_DESTINATIONS.map((tab) => (
        <Tabs.Screen key={tab.id} name={tab.id} options={{ title: tab.label }} />
      ))}
    </Tabs>
  );
}
