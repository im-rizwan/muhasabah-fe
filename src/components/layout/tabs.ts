import type { ImageSourcePropType } from 'react-native';
import type { TabBarItem } from '@/components/ui/TabBar';
import type { ThemeId } from '@/theme';

/**
 * The four top-level destinations: today, what the person planned, their
 * worship, and how it has been going. What they learn and look after (Growth)
 * is a page of its own, opened from Quick, which stands beside these four on
 * every one of their pages.
 * Route names are the folder names under (tabs).
 */
export const TABS: TabBarItem[] = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'plan', label: 'Plan', icon: 'tasks' },
  { id: 'worship', label: 'Worship', icon: 'salah' },
  { id: 'rhythm', label: 'Rhythm', icon: 'rhythm' },
];

/**
 * Quick: not a place but a press that opens its sheet over the page someone is
 * on (features/quick). Beside the capsule it is a round button (QuickButton), and
 * beside Apple's tab bar an item in a circle of its own that never opens a page.
 */
export const QUICK: TabBarItem = { id: 'quick', label: 'Quick', icon: 'quick' };

/**
 * The same line icons as template images for Apple's tab bar on iOS 26+
 * (SystemTabs), which tints them itself. Made by scripts/generate-tab-icons.mjs.
 */
export const TAB_TEMPLATE_ICONS: Record<string, ImageSourcePropType> = {
  today: require('../../../assets/tab-icons/today.png'),
  tasks: require('../../../assets/tab-icons/tasks.png'),
  salah: require('../../../assets/tab-icons/salah.png'),
  rhythm: require('../../../assets/tab-icons/rhythm.png'),
  quick: require('../../../assets/tab-icons/quick.png'),
};

/** Quick beside Apple's tab bar, filled as QuickButton is. Its colours are in the picture: the bar gives an item none of its own. */
export const QUICK_ROUND: Record<ThemeId, ImageSourcePropType> = {
  light: require('../../../assets/tab-icons/quick-round-light.png'),
  dark: require('../../../assets/tab-icons/quick-round-dark.png'),
  contrast: require('../../../assets/tab-icons/quick-round-contrast.png'),
};
