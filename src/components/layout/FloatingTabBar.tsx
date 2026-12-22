import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { TabBar } from '@/components/ui/TabBar';
import { makeStyles } from '@/theme';
import { useTabBarInset, useTabBarLayout } from './tab-bar-inset';
import { TABS } from './tabs';

export type TabBarRenderProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** The capsule, floating over the content (which scrolls beneath it). */
export function FloatingTabBar({ state, navigation }: TabBarRenderProps) {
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
