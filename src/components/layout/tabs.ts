import type { ImageSourcePropType } from 'react-native';
import type { TabBarItem } from '@/components/ui/TabBar';

/**
 * The five top-level destinations, the most the TabBar takes: today, what the
 * person planned, their worship, what they learn and look after, and how it
 * has been going.
 * Route names are the folder names under (tabs).
 */
export const TABS: TabBarItem[] = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'plan', label: 'Plan', icon: 'tasks' },
  { id: 'worship', label: 'Worship', icon: 'salah' },
  { id: 'growth', label: 'Growth', icon: 'intention' },
  { id: 'rhythm', label: 'Rhythm', icon: 'rhythm' },
];

/**
 * The same line icons as template images for Apple's tab bar on iOS 26+
 * (SystemTabs), which tints them itself. Made by scripts/generate-tab-icons.mjs.
 */
export const TAB_TEMPLATE_ICONS: Record<string, ImageSourcePropType> = {
  today: require('../../../assets/tab-icons/today.png'),
  tasks: require('../../../assets/tab-icons/tasks.png'),
  salah: require('../../../assets/tab-icons/salah.png'),
  intention: require('../../../assets/tab-icons/intention.png'),
  rhythm: require('../../../assets/tab-icons/rhythm.png'),
};
