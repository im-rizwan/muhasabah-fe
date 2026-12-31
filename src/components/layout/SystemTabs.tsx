import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useEffect, useState } from 'react';
import { openQuick } from '@/features/quick/QuickSheet';
import { useTheme } from '@/theme';
import { withAlpha } from '@/utils/color';
import { haptics } from '@/utils/haptics';
import { native as feel } from '../../../modules/tab-feel';
import { QUICK, QUICK_ROUND, TABS, TAB_TEMPLATE_ICONS } from './tabs';

/**
 * TabScreen already pads its content by the safe area, on every platform. Left
 * alone, react-native-screens also has iOS add the same insets to each tab's
 * first scroll view, so the page starts one status bar too low: hence
 * `disableAutomaticContentInsets` below.
 *
 * The icons arrive a moment after iOS has laid the bar out without them, and it
 * then leaves the open tab's label cut to "Tod…" until something changes. A
 * tint nobody can tell apart from the first makes it lay the bar out again.
 * On the first start after an install the icons can take seconds, and then other
 * labels are cut too, so it's done three times.
 */
const ALMOST_OPAQUE = 0.99;
const ICONS_IN_MS = [600, 1800, 4000];
function useLaidOutAgain(): boolean {
  const [again, setAgain] = useState(false);
  useEffect(() => {
    const timers = ICONS_IN_MS.map((ms) => setTimeout(() => setAgain((on) => !on), ms));
    return () => timers.forEach(clearTimeout);
  }, []);
  return again;
}

/**
 * Gliding along Apple's bar is its own: the glass goes with the finger, and the tab it is let go on opens. What the app
 * adds is the feel of the capsule: a tick for each tab passed (modules/tab-feel) and a clear one as another tab opens.
 */
const ASK_AGAIN_MS = 500;
/** A slow start can take a while to put the bar on the screen. */
const TRIES = 60;
function useFeel(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;
    let gone = false;
    const ask = async (): Promise<void> => {
      tries += 1;
      const found = await feel?.start().catch(() => false);
      if (found === false && !gone && tries < TRIES) timer = setTimeout(() => void ask(), ASK_AGAIN_MS);
    };
    void ask();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, []);
}

/** Only a tap opens Quick: a finger that glided along the bar and was let go on it stays on the page it is on, as beside the capsule. */
function pressQuick(): void {
  if (feel?.glided()) return;
  haptics.land();
  openQuick();
}

/**
 * Apple's own tab bar, used on iPhone with iOS 26 or later (usesSystemGlass),
 * so the bar carries the system Liquid Glass material by itself. Same tabs,
 * order, labels and line icons as the capsule; the selected tab is tinted
 * accent; labels stay visible (the bar never minimises); no badges. A press on
 * the open tab returns its stack to the top and scrolls to the top, as the
 * system does. The fifth item is Quick, which is no page, so it stands apart from
 * the four as the capsule's round button does: iOS puts an item with the search
 * role in a glass circle of its own, whatever its picture and name. The bar
 * doesn't select it (`disabled`) but still says it was pressed, and that opens
 * the sheet over the page they are on. Content leaves room for the bar from the safe area (TabStack).
 */
export function SystemTabs() {
  const theme = useTheme();
  const laidOut = useLaidOutAgain();
  useFeel();
  return (
    <NativeTabs tintColor={laidOut ? theme.colors.accent : withAlpha(theme.colors.accent, ALMOST_OPAQUE)} minimizeBehavior="never">
      {TABS.map((tab) => (
        <NativeTabs.Trigger
          key={tab.id}
          name={tab.id}
          disableAutomaticContentInsets
          listeners={({ navigation }) => ({
            tabPress: () => {
              if (!navigation.isFocused()) haptics.land();
            },
          })}
        >
          {/* Without the mode named, only the open tab's icon would take a colour, and the bar would draw them all in the files' own */}
          <NativeTabs.Trigger.Icon src={TAB_TEMPLATE_ICONS[tab.icon]} renderingMode="template" />
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
      <NativeTabs.Trigger name={QUICK.id} role="search" accessibilityLabel={QUICK.label} disabled listeners={{ tabPress: pressQuick }} disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon src={QUICK_ROUND[theme.id]} renderingMode="original" />
        <NativeTabs.Trigger.Label>{QUICK.label}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
