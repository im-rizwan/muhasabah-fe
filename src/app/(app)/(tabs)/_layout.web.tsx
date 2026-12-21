import { Tabs } from 'expo-router';
import { useToastAnchorOnFocus } from '@/components/layout/toast-anchor';
import { MAIN_DESTINATIONS } from '@/features/web/destinations';
import { useTheme } from '@/theme';

/**
 * The four tabs on the web: the same routes as the phone, with no bottom
 * capsule (the web shell's side menu or drawer is the navigation). Toasts
 * sit near the bottom of the content.
 */
export default function TabsLayout() {
  const theme = useTheme();
  // Toast README, Platforms: on the web, 24 from the bottom (toast-placement.web.ts sets the start)
  useToastAnchorOnFocus(theme.space[6]);
  return (
    <Tabs tabBar={() => null} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.colors.canvas } }}>
      {MAIN_DESTINATIONS.map((tab) => (
        <Tabs.Screen key={tab.id} name={tab.id} options={{ title: tab.label }} />
      ))}
    </Tabs>
  );
}
