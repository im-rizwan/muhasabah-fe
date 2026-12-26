import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from '@/components/ui/Text';
import type { RoutineCalendar } from '@/api/routine';
import { shiftDay, type Day } from '@/features/shared/dates';
import { makeStyles, useTheme } from '@/theme';
import { decorativeSvgProps } from '@/utils/a11y';
import { nextOf, versionOn, without } from '../versions';
import { shortDay } from '../words';

const BAR = 10;
const PILL = 30;
const LIFT = 14;
const TICK = 8;
/** The picture before it knows how wide it is. */
const FIRST_WIDTH = 320;

interface Shape {
  /** Where the stretch begins and ends, in parts of the whole; none: only the everyday line. */
  from?: number;
  to?: number;
  /** Where today is. */
  now?: number;
  /** Nothing is planned: only what it could look like. */
  could?: boolean;
}

/**
 * The everyday line, and a stretch that takes over for some days: the line
 * steps up into it, goes on underneath as dots, and is back after. The words
 * in and under it are the parent's.
 */
function Lines({ shape: { from, to, now, could }, width, name }: { shape: Shape; width: number; name?: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const has = from !== undefined && to !== undefined;
  const base = has ? PILL + LIFT + BAR / 2 : TICK + BAR / 2;
  const [a, b] = [(from ?? 1) * width, (to ?? 1) * width];
  const round = BAR / 2;
  const top = PILL / 2;
  const nowInside = has && now !== undefined && now > from && now < to;
  return (
    <View style={{ height: base + BAR / 2 + TICK }}>
      <Svg width={width} height={base + BAR / 2 + TICK} style={styles.lines} {...decorativeSvgProps}>
        {has ? (
          <>
            <Path d={could ? `M${round} ${base}H${width - round}` : `M${round} ${base}H${a - round}M${b + round} ${base}H${width - round}`} stroke={colors.accent} strokeWidth={BAR} strokeLinecap="round" fill="none" />
            {could ? null : <Path d={`M${a + BAR} ${base}H${b - BAR}`} stroke={colors.presence2} strokeWidth={3} strokeDasharray="2 8" strokeLinecap="round" fill="none" />}
            <Path d={`M${a - 2} ${base}C${a + 10} ${base} ${a - 6} ${top} ${a + 8} ${top}M${b + 2} ${base}C${b - 10} ${base} ${b + 6} ${top} ${b - 8} ${top}`} stroke={colors.dawn} strokeWidth={could ? 1 : 2} strokeDasharray={could ? '3 4' : undefined} fill="none" />
          </>
        ) : (
          <Path d={`M${round} ${base}H${width - round}`} stroke={colors.accent} strokeWidth={BAR} strokeLinecap="round" fill="none" />
        )}
      </Svg>
      {has ? (
        <View style={[styles.pill, could && styles.could, { left: a + 6, width: Math.max(0, b - a - 12) }]}>
          {name ? (
            <Text variant="caption" color="dawn" weight={600} align="center" numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {name}
            </Text>
          ) : null}
        </View>
      ) : null}
      {now !== undefined ? <View style={[styles.now, { left: now * width - 1 }, nowInside ? { top: PILL, height: LIFT + BAR + TICK } : { top: base - BAR / 2 - TICK, height: BAR + TICK * 2 }]} /> : null}
    </View>
  );
}

function Drawing({ shape, name }: { shape: Shape; name?: string }) {
  const [width, setWidth] = useState(FIRST_WIDTH);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Lines shape={shape} width={width} name={name} />
    </View>
  );
}

/** One of the two kinds, for the cards that explain them. */
export function KindPicture({ kind }: { kind: 'always' | 'while' }) {
  return <Drawing shape={kind === 'always' ? {} : { from: 0.32, to: 0.68 }} />;
}

const UPCOMING = { from: 0.36, to: 0.72, now: 0.12 };
const ON = { from: 0.14, to: 0.74 };

/** The person's own routine as a line: today on it, and what takes over now or next. */
export function RoutineMap({ calendar, today }: { calendar: RoutineCalendar | undefined; today: Day }) {
  const styles = useStyles();
  const on = versionOn(calendar, today);
  const next = on
    ? on
    : (calendar?.versions
        .map((version) => ({ version, row: nextOf(calendar, version.id, today) }))
        .filter((x): x is { version: (typeof x)['version']; row: NonNullable<(typeof x)['row']> } => !!x.row)
        .sort((x, y) => (x.row.startDate < y.row.startDate ? -1 : 1))[0] ?? null);

  if (!next || !calendar) {
    return (
      <View style={styles.card}>
        <Drawing shape={{ from: 0.3, to: 0.8, now: UPCOMING.now, could: true }} name="For a while" />
        <Text variant="caption" color="inkMuted">
          Your everyday routine goes on, day after day. Something for a while, like Ramadan or a trip, takes over on its days. Then your everyday routine is back.
        </Text>
      </View>
    );
  }
  const { version, row } = next;
  const after = shiftDay(row.endDate, 1);
  const then = without(calendar, row, after) ?? 'your everyday routine';
  const words = on
    ? `${version.name} is on until ${shortDay(row.endDate, today)}. Then ${then} is back by itself.`
    : `${version.name} takes over on ${shortDay(row.startDate, today)}. On ${shortDay(after, today)}, ${then} is back by itself.`;
  // Not to scale: a month and a week both have room for their name. Inside it, today is as far along as it is
  const length = Math.max(1, days(row.startDate, row.endDate));
  const along = Math.min(0.92, Math.max(0.08, days(row.startDate, today) / length));
  const shape = on ? { ...ON, now: ON.from + (ON.to - ON.from) * along } : UPCOMING;
  return (
    <View style={styles.card}>
      <Drawing shape={shape} name={version.name} />
      <Text variant="caption" color="inkMuted">
        {words}
      </Text>
    </View>
  );
}

const days = (a: Day, b: Day) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, padding: t.space[4], gap: t.space[3] },
  lines: { position: 'absolute', left: 0, top: 0 },
  pill: {
    position: 'absolute',
    top: 0,
    height: PILL,
    paddingHorizontal: t.space[2],
    borderRadius: PILL / 2,
    borderWidth: 1,
    borderColor: t.colors.dawn,
    backgroundColor: t.colors.dawnSoft,
    justifyContent: 'center',
  },
  could: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  now: { position: 'absolute', width: 2, borderRadius: 1, backgroundColor: t.colors.ink },
}));
