import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles } from '@/theme';
import { Card } from './Card';
import { Text } from './Text';

export interface StatCardProps {
  /** A short figure in tabular numerals: "41", "2 h 30". */
  value: string;
  /** Two or three words for what the number counts: "Days this season". */
  label: string;
  /** A quiet tag for something that only grows: "6 this week". Never a drop or a rank. */
  note?: string;
  /** One supporting line below a hairline. */
  detail?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

// .mh-stat__note: 3px vertical padding. .mh-stat__detail: 15/22.
const NOTE_PADDING_V = 3;
const DETAIL_TEXT = 15;
const DETAIL_LINE = 22;
// Two abreast on a phone: past this a long month ("December") would break inside the word
const LABEL_MAX_SCALE = 1.6;

/**
 * One meaningful number about the person's own practice. Counts presence,
 * never absence: no percentiles, ranks, streaks or negative deltas. Stretches
 * to its container's width; to pair two on a phone, put them in a row and give
 * each `style={{ flex: 1 }}` (never three in a row).
 */
export function StatCard({ value, label, note, detail, style }: StatCardProps) {
  const styles = useStyles();
  const summary = [value, label, note].filter(Boolean).join(', ');
  return (
    <Card style={[styles.card, style]}>
      <View accessible accessibilityLabel={summary}>
        <View style={styles.top}>
          <Text variant="figure" style={styles.value}>
            {value}
          </Text>
          {note ? (
            <Text variant="caption" weight={500} color="accentInk" numberOfLines={1} style={styles.note}>
              {note}
            </Text>
          ) : null}
        </View>
        <Text variant="overline" color="inkMuted" style={styles.label} maxFontSizeMultiplier={LABEL_MAX_SCALE}>
          {label}
        </Text>
      </View>
      {detail != null && detail !== false && detail !== '' ? (
        <View style={styles.detail}>
          {typeof detail === 'string' || typeof detail === 'number' ? <Text style={styles.detailText}>{detail}</Text> : detail}
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  // .mh-stat tightens the card's gap to space-1 and fills its container's width.
  // space-5 at the sides, so two abreast on a phone hold "Studied in December" on one line.
  card: { gap: t.space[1], minWidth: 0, alignSelf: 'stretch', paddingHorizontal: t.space[5] },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: t.space[3] },
  value: { flexShrink: 1 },
  note: {
    flexShrink: 0,
    paddingVertical: NOTE_PADDING_V,
    paddingHorizontal: t.space[2],
    borderRadius: t.radius.xs,
    backgroundColor: t.colors.accentSoft,
    overflow: 'hidden',
  },
  label: { marginTop: t.space[1] },
  detail: { marginTop: t.space[4], paddingTop: t.space[4], borderTopWidth: 1, borderTopColor: t.colors.line },
  detailText: { fontSize: DETAIL_TEXT, lineHeight: DETAIL_LINE },
}));
