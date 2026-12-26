import { View } from 'react-native';
import { router } from 'expo-router';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { goBackOr } from '@/features/navigation';
import { makeStyles } from '@/theme';
import { LISTS, shownCount } from '../logic';
import { useEveryList } from '../queries';
import { SETTINGS_FALLBACK, listHref } from './ListScreen';

const BODY = 'The choices you see when you log something. Add your own wording; built-in items stay as they are.';
const FOOTER = 'Each list has built-in items and any you add. Skills and lists of your own live under Growth, and intentions under Plan.';

/**
 * Settings › Your lists (LS-Lists, LS-Loading): the ten lists logs choose
 * from, each with how many choices it offers. A list that couldn't be read
 * still opens (its own screen says so); only its count is missing.
 */
export function YourListsScreen() {
  const styles = useStyles();
  const lists = useEveryList();
  const { pending, error } = sectionLoad(lists);
  const showSkeleton = useDelayed(pending);
  const back = () => goBackOr(SETTINGS_FALLBACK);
  const anyData = lists.some((q) => q.data !== undefined);

  if (pending && !anyData) {
    return (
      <SettingsScreen backLabel="Settings" onBack={back} title="Choices when you log">
        {showSkeleton ? <SectionSkeleton rows={7} /> : null}
      </SettingsScreen>
    );
  }

  return (
    <SettingsScreen backLabel="Settings" onBack={back} title="Choices when you log" body={BODY}>
      {error ? <LoadError what="your lists" error={error} onRetry={() => retryLoad(lists)} /> : null}
      <View style={styles.block}>
        <ListGroup footer={FOOTER}>
          {LISTS.map((c, i) => {
            const data = lists[i]?.data;
            return (
              <ListRow
                key={c.list}
                icon={c.icon}
                title={c.title}
                value={data ? String(shownCount(data)) : undefined}
                chevron
                onPress={() => router.push(listHref(c.list))}
              />
            );
          })}
        </ListGroup>
      </View>
    </SettingsScreen>
  );
}

const useStyles = makeStyles(() => ({
  block: { alignSelf: 'stretch' },
}));
