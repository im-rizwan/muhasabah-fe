import { View } from 'react-native';
import { Text } from '@/components/ui/Text';
import type { Day } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { FoldedRows } from './FoldedRows';
import { OtherRoutines } from './OtherRoutines';
import type { PartOfToday } from './parts';

/** More than this and the prayers' section would be a page of its own. */
const SHOWN = 3;
const ROOM = 6;

/**
 * Under the five prayers, in their card: the worship that the person added.
 * A band with a heading of its own stands between the two, so nobody takes
 * what they chose for something that is asked of everyone.
 */
export function OtherIbadah({ part: { items, others, left, of }, ready, day, past = false }: { part: PartOfToday; ready: boolean; day: Day; /** A day gone by. */ past?: boolean }) {
  const styles = useStyles();
  return (
    <View testID="other-ibadah">
      {/* With only another routine's things, its own name stands there */}
      {items.length ? (
        <View style={styles.band}>
          <Text variant="caption" weight={600} accessibilityRole="header" aria-level={3} style={styles.title}>
            Beyond the five
          </Text>
          {of ? (
            <Text variant="caption" color="inkMuted" tabular>
              {left ? `${of - left} of ${of} done` : 'All done'}
            </Text>
          ) : null}
        </View>
      ) : null}
      <FoldedRows items={items} show={SHOWN} ready={ready} day={day} label="Beyond the five" under doneToo={past} />
      <OtherRoutines groups={others} room={ROOM - Math.min(SHOWN, items.length)} ready={ready} day={day} under all={past} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  band: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: t.space[3],
    paddingVertical: t.space[2],
    paddingHorizontal: t.space[4],
    borderTopWidth: 1,
    borderTopColor: t.colors.line,
    backgroundColor: t.colors.surfaceSunken,
  },
  title: { flexShrink: 1 },
}));
