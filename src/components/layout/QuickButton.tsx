import { Platform, Pressable, View } from 'react-native';
import { TAB_BAR_HEIGHT } from '@/components/ui/TabBar';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { isHovered, usePressFade } from '@/components/web/hover';
import { makeStyles } from '@/theme';
import { haptics } from '@/utils/haptics';
import { QUICK } from './tabs';

const ICON_LABEL_GAP = 2;
// As large as "Quick" gets inside the round button
const LABEL_MAX_SCALE = 1.4;

/** The round button beside the tab bar, on every tab: opens Quick over the page (features/quick/QuickSheet). */
export function QuickButton({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  const fade = usePressFade();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={QUICK.label}
      accessibilityHint="Qibla, Quran, dhikr, logging and search"
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={QUICK.label}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={(state) => [styles.button, fade, (state.pressed || isHovered(state)) && styles.pressed]}
    >
      <View style={styles.inside}>
        <Icon name={QUICK.icon} color="onAccent" />
        <Text variant="caption" color="onAccent" weight={600} numberOfLines={1} maxFontSizeMultiplier={LABEL_MAX_SCALE} style={Platform.OS === 'web' ? null : styles.label}>
          {QUICK.label}
        </Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  button: {
    width: TAB_BAR_HEIGHT,
    minHeight: TAB_BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    boxShadow: t.shadows.overlay,
  },
  pressed: { backgroundColor: t.colors.accentPressed },
  inside: { alignItems: 'center', gap: ICON_LABEL_GAP },
  label: { fontSize: 12, lineHeight: 16 },
}));
