import { router } from 'expo-router';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { ScreenHeader } from '@/components/layout/ScreenHeader';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { Card } from '@/components/ui/Card';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { ASR_NAMES, formatPreviewTime, PRAYERS } from '@/features/onboarding/prayer-methods';
import { PauseBody } from '@/features/pause/ui/PauseScreen';
import { localDay } from '@/features/today/date';
import { useNow } from '@/features/today/useNow';
import { makeStyles } from '@/theme';
import { todayAt, usePlace } from '@/trial-app/place';

/** The whole trial: the pause's own page, and the place its prayer times are for. */
export default function Trial() {
  const styles = useStyles();
  const insets = useScreenInsets();
  const place = usePlace((s) => s.place);
  const day = localDay(useNow());
  const times = place ? todayAt(place, day) : null;
  return (
    <KeyboardAwareScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={[styles.content, { paddingTop: insets.top + styles.top.marginTop, paddingBottom: insets.bottom }]}>
      <ScreenHeader overline="Trial" title="Pause before apps" body="For apps that take more of your day than you’d like. A short pause comes first, and then you choose." />
      <PauseBody alone />
    </KeyboardAwareScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: t.space[5], gap: t.space[6] },
  top: { marginTop: t.space[4] },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -t.space[3] },
  time: { alignItems: 'center', gap: t.space[1] },
}));
