import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Haptics per design-system/1-platforms.md: a light impact on primary actions
 * and logging, a selection tick on segmented controls. Never for errors.
 */
export const haptics = {
  light(): void {
    if (Platform.OS === 'web') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  },
  selection(): void {
    if (Platform.OS === 'web') return;
    Haptics.selectionAsync().catch(() => undefined);
  },
};
