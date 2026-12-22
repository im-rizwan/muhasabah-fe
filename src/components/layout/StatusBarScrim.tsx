import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles } from '@/theme';
import { withAlpha } from '@/utils/color';

// Enough to keep the clock and battery readable over a list going past
const OPACITY = 0.94;

/**
 * The page's own colour behind the phone's status bar, over every screen, so
 * what scrolls up goes under it instead of through the clock. It can't be seen
 * until something scrolls. A browser has its own bar, so there's none on the web.
 */
export function StatusBarScrim() {
  const styles = useStyles();
  const { top } = useSafeAreaInsets();
  if (Platform.OS === 'web' || !top) return null;
  return <View pointerEvents="none" testID="status-bar-scrim" style={[styles.scrim, { height: top }]} />;
}

const useStyles = makeStyles((t) => ({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: withAlpha(t.colors.canvas, OPACITY) },
}));
