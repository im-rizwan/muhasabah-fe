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
  // Toast README: 40 from the bottom on a screen with no tab bar and no bottom action
  useToastAnchorOnFocus(theme.space[10]);
  return (
    <Tabs tabBar={() => null} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.colors.canvas } }}>
      {MAIN_DESTINATIONS.map((tab) => (
        <Tabs.Screen key={tab.id} name={tab.id} options={{ title: tab.label }} />
      ))}
    </Tabs>
  );
}
