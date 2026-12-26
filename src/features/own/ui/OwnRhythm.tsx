import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { RangeInsights } from '@/api/rhythm';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { displayTime, fromMinutes } from '@/features/prayer-times/time';
import { eachDay, type Day } from '@/features/rhythm/dates';
import type { PresenceLevel } from '@/components/ui/RhythmCalendar';
import { Square } from '@/features/rhythm/ui/Square';
import { shortDay } from '@/features/routine/words';
import { makeStyles, size as sizes, useTheme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { iconOf, num, numberWords } from '../logic';

type List = NonNullable<RangeInsights['own']>[number];
type Item = List['items'][number];

const DAYS_ONE_BY_ONE = 31;
const WORDS_SHOWN = 3;
const days = (n: number) => `${num(n)} ${n === 1 ? 'day' : 'days'}`;

/**
 * The person's own lists over a range, each thing as it was kept: the days it
 * was logged, how many in all, or how a measurement moved. It says only what
 * is there: no share, no goal, nothing missed.
 */
export function OwnRhythm({ lists, from, to, today }: { lists: readonly List[]; from: Day; to: Day; today: Day }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <SectionTitle>Your lists</SectionTitle>
      {lists.map((l) => (
        <Card key={l.id} style={styles.card}>
          <View style={styles.title}>
            <Icon name={iconOf(l)} size={sizes.iconSm} color="accent" />
            <Text variant="headline" accessibilityRole="header" style={styles.name}>
              {l.name}
            </Text>
            {l.archived ? (
              <Text variant="caption" color="inkMuted">
                Put away
              </Text>
            ) : null}
          </View>
          {l.items.map((i, x) => (
            <Row key={i.id} item={i} from={from} to={to} today={today} divider={x > 0} />
          ))}
        </Card>
      ))}
      <Text variant="caption" color="inkMuted" style={styles.foot}>
        Your lists stand on their own. They don’t change any other number here.
      </Text>
    </View>
  );
}

/** "21 days", "240 pages · 12 days", "72.4 kg, from 73.6", "Last at 5:10 AM". */
export function rangeWordsOf(item: Item): string {
  const last = item.values[item.values.length - 1];
  const first = item.values[0];
  if (item.kind === 'COUNT') return `${numberWords(item, item.total ?? 0)} · ${days(item.days.length)}`;
  if (item.kind === 'AMOUNT' && last) {
    const now = numberWords(item, last.n, last.m);
    return item.values.length > 1 && first ? `${now}, from ${last.m === undefined ? num(first.n) : `${num(first.n)}/${num(first.m ?? 0)}`}` : now;
  }
  if (item.kind === 'TIME' && last) return `Last at ${displayTime(fromMinutes(last.n))}`;
  return item.times > item.days.length ? `${num(item.times)} times · ${days(item.days.length)}` : days(item.days.length);
}

function Row({ item, from, to, today, divider }: { item: Item; from: Day; to: Day; today: Day; divider: boolean }) {
  const styles = useStyles();
  const line = item.kind === 'AMOUNT' && item.values.length > 1;
  const all = item.values.flatMap((v) => (v.m === undefined ? [v.n] : [v.n, v.m]));
  return (
    <View style={[styles.item, divider && styles.divider]}>
      <View accessible style={styles.head}>
        <Text variant="label" style={styles.name}>
          {item.name}
        </Text>
        <Text variant="caption" color="inkMuted" tabular>
          {rangeWordsOf(item)}
        </Text>
      </View>
      {line ? <Line values={item.values} from={from} to={to} /> : item.kind === 'NOTE' ? null : <Strip on={item.days} from={from} to={to} />}
      {line ? (
        <Text variant="caption" color="inkMuted" tabular>
          {item.pair ? `${days(item.days.length)} logged` : `Between ${num(Math.min(...all))} and ${num(Math.max(...all))} · ${days(item.days.length)}`}
        </Text>
      ) : null}
      {item.words.slice(0, WORDS_SHOWN).map((w, i) => (
        <Text key={i} variant="caption" color="inkMuted">
          {`${shortDay(w.date, today).replace(/^./, (c) => c.toUpperCase())}: ${w.text}`}
        </Text>
      ))}
    </View>
  );
}

/** A square for each day, or for each week of a longer stretch: deeper with more days in it. */
function Strip({ on, from, to }: { on: readonly Day[]; from: Day; to: Day }) {
  const styles = useStyles();
  const all = eachDay(from, to);
  const logged = new Set(on);
  const cells: PresenceLevel[] = [];
  if (all.length <= DAYS_ONE_BY_ONE) for (const d of all) cells.push(logged.has(d) ? 3 : 0);
  else {
    for (let i = 0; i < all.length; i += 7) {
      const n = all.slice(i, i + 7).filter((d) => logged.has(d)).length;
      cells.push(n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 3 : 4);
    }
  }
  return (
    <View style={styles.strip} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {cells.map((level, i) => (
        <Square key={i} level={level} style={styles.cell} />
      ))}
    </View>
  );
}

const HEIGHT = 64;
const DOT = 3;
/** With more points than this, only the line and its last point. */
const MOST_DOTS = 31;

/** How a measurement moved, by date. Two numbers are two lines. */
function Line({ values, from, to }: { values: Item['values']; from: Day; to: Day }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(300);
  const at = (d: Day) => Date.parse(d) / 86_400_000;
  const span = Math.max(1, at(to) - at(from));
  const lines = values[0]!.m === undefined ? [values.map((v) => v.n)] : [values.map((v) => v.n), values.map((v) => v.m ?? v.n)];
  const all = lines.flat();
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const x = (i: number) => DOT + 1 + ((at(values[i]!.date) - at(from)) / span) * (width - 2 * DOT - 2);
  const y = (n: number) => (high === low ? HEIGHT / 2 : DOT + 1 + ((high - n) / (high - low)) * (HEIGHT - 2 * DOT - 2));
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={width} height={HEIGHT} {...decorativeSvgProps}>
        {lines.map((ns, l) => (
          <Path key={l} d={ns.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join('')} stroke={l ? colors.presence2 : colors.accent} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" />
        ))}
        {lines.map((ns, l) => ns.map((n, i) => (ns.length <= MOST_DOTS || i === ns.length - 1 ? <Circle key={`${l}-${i}`} cx={x(i)} cy={y(n)} r={DOT} fill={l ? colors.presence2 : colors.accent} /> : null)))}
      </Svg>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { padding: t.space[4], gap: t.space[3] },
  title: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  name: { flexGrow: 1, flexShrink: 1 },
  item: { gap: t.space[2] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line, paddingTop: t.space[3] },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: t.space[3] },
  strip: { flexDirection: 'row', gap: 2 },
  cell: { flex: 1, height: 16, borderRadius: 3 },
  foot: { paddingHorizontal: t.space[1] },
}));
