import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { ScreenHeader } from '@/components/layout/ScreenHeader';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';

/**
 * Placeholder for Today, which is outside the auth module. It only greets
 * and links to Account so the signed-in screens can be reached.
 * PROPOSED copy throughout.
 */
export default function Today() {
  const styles = useStyles();
  const insets = useScreenInsets();
  const name = useAuthStore((s) => s.user?.displayName);
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <ScreenHeader overline="Today" title={name ? `Assalamu alaikum, ${name}` : 'Assalamu alaikum'} />
      </View>
      <ListGroup>
        <ListRow icon="settings" title="Account" chevron onPress={() => router.push('/account')} />
      </ListGroup>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { paddingHorizontal: t.space[5], gap: t.space[6] },
  header: { paddingTop: t.space[6] },
}));
