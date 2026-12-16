import { router } from 'expo-router';
import { TabScreen } from '@/components/layout/TabScreen';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { PROFILE_HREF } from '@/features/navigation';
import { useAuthStore } from '@/store/auth';

/**
 * Placeholder for Today (module 04 replaces it). It only greets and links to
 * Account so the signed-in screens can be reached.
 * PROPOSED copy throughout.
 */
export default function Today() {
  const name = useAuthStore((s) => s.user?.displayName);
  return (
    <TabScreen overline="Today" title={name ? `Assalamu alaikum, ${name}` : 'Assalamu alaikum'}>
      <ListGroup>
        <ListRow icon="settings" title="Account" chevron onPress={() => router.push(PROFILE_HREF)} />
      </ListGroup>
    </TabScreen>
  );
}
