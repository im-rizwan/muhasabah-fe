import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { useTabBarInset, useTabBarLayout } from '@/components/layout/tab-bar-inset';
import { useToastAnchorOnFocus } from '@/components/layout/toast-anchor';
import { TabBar, type TabBarItem } from '@/components/ui/TabBar';
import { makeStyles, useTheme } from '@/theme';

/**
 * The four top-level destinations (TabBar README, first release). Reflect
 * (journal) returns later as a fifth tab between Worship and Growth.
 * Route names are the folder names under (tabs).
 */
const TABS: TabBarItem[] = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'worship', label: 'Worship', icon: 'salah' },
  { id: 'growth', label: 'Growth', icon: 'intention' },
  { id: 'rhythm', label: 'Rhythm', icon: 'rhythm' },
];

type TabBarRenderProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

export default function TabsLayout() {
  const theme = useTheme();
  const inset = useTabBarInset();
  // Toasts sit just above the capsule on every tab screen
  useToastAnchorOnFocus(inset.toastBottom);
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.colors.canvas } }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.id} name={tab.id} options={{ title: tab.label }} />
      ))}
    </Tabs>
  );
}

/** The capsule, floating over the content (which scrolls beneath it). */
function FloatingTabBar({ state, navigation }: TabBarRenderProps) {
  const styles = useStyles();
  const { barBottom } = useTabBarInset();
  const current = state.routes[state.index]?.name;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: barBottom }]}>
      <TabBar
        items={TABS}
        value={current}
        onLayout={(e) => useTabBarLayout.setState({ height: Math.round(e.nativeEvent.layout.height) })}
        onChange={(id) => {
          const route = state.routes.find((r) => r.name === id);
          if (!route) return;
          // A press on the open tab lets its stack pop to the top
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (id !== current && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { position: 'absolute', left: t.space[4], right: t.space[4] },
}));
