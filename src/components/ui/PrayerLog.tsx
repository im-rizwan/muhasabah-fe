import type { ReactNode } from 'react';
import { View } from 'react-native';
import { fontFace, makeStyles, typeStyles } from '@/theme';
import { CheckRow } from './CheckRow';
import type { MarkState } from './Mark';
import { Text } from './Text';

/**
 * prayed: on time. later: prayed after its time. madeUp: a missed prayer made
 * up later (qada); it looks like `later`. missed: not prayed. open: its time
 * has come. upcoming: not yet, and not interactive.
 */
export type PrayerStatus = 'prayed' | 'later' | 'madeUp' | 'missed' | 'open' | 'upcoming';

export interface PrayerLogItem {
  name: string;
  /** The prayer's name in Arabic, shown beside it (from the API, never typed). */
  arabic?: string;
  /** Local time, already formatted, e.g. "5:12 AM". */
  time: string;
  status: PrayerStatus;
  /** The open prayer whose time it is now: its circle takes the accent. */
  due?: boolean;
  /** Said under the name in place of the status's own words, e.g. "Now, until 3:42 PM" or "Prayed · Home". */
  note?: string;
}

export interface PrayerLogProps {
  prayers: PrayerLogItem[];
  /** A press on a circle, for the row at `index`: mark it, or take the mark back. */
  onMark?: (index: number) => void;
  /** A press on the rest of the row (name, status, time): open the details sheet. */
  onRowPress?: (index: number) => void;
  /** Accessible name of the list. Default "Salah today". */
  label?: string;
  /** Drawn over the rows, in the same card (Today: the day's arc). */
  header?: ReactNode;
  /** Drawn under the rows, in the same card (Today: the worship they added). It brings its own line above it. */
  footer?: ReactNode;
}

/** Each state has a word as well as a mark, so nothing relies on colour. */
export const PRAYER_STATUS_TEXT: Record<PrayerStatus, string> = {
  prayed: 'Prayed',
  later: 'Prayed later',
  madeUp: 'Made up',
  missed: 'Not prayed · make up when you can',
  open: 'Log when ready',
  upcoming: 'Upcoming',
};

/** The same words as screen readers say them (3-accessibility.md: "Asr: Not prayed, make up when you can"). */
export const PRAYER_STATUS_SPOKEN: Record<PrayerStatus, string> = {
  ...PRAYER_STATUS_TEXT,
  missed: 'Not prayed, make up when you can',
};

/** What a press on the circle does from here, for screen readers. */
const MARK_HINT: Partial<Record<PrayerStatus, string>> = {
  open: 'Marks it prayed',
  missed: 'Opens the choices, like Made up',
  prayed: 'Clears this log',
  later: 'Clears this log',
  madeUp: 'Clears this log',
};

const AR_TEXT = 18;
const AR_LINE = 24;
const TIME_TEXT = 15;
const TIME_LINE = 20;

function markState(p: PrayerLogItem): MarkState {
  switch (p.status) {
    case 'prayed':
      return 'done';
    case 'later':
    case 'madeUp':
      return 'later';
    case 'open':
      return p.due ? 'due' : 'open';
    default:
      return p.status;
  }
}

/**
 * The five daily prayers as a calm, private checklist. Press a circle to mark
 * a prayer, press it again to take the mark back; press the row for the rest
 * (prayed later, not prayed, where, a note). Never red, never crosses: a
 * missed prayer points to a way back, and its circle opens the choices.
 *
 * Controlled: each row shows `prayers[i].status` and nothing else. The screen
 * updates its data at once (optimistic) and puts the old status back if saving
 * fails. Without onMark the circles show the status but can't be pressed.
 */
export function PrayerLog({ prayers, onMark, onRowPress, label, header, footer }: PrayerLogProps) {
  const styles = useStyles();
  return (
    <View style={styles.list}>
      {header ? <View style={styles.head}>{header}</View> : null}
      <View accessibilityRole="list" accessibilityLabel={label ?? 'Salah today'}>
        {prayers.map((p, i) => (
          <PrayerRow
            key={`${p.name}-${i}`}
            prayer={p}
            divider={i > 0}
            onMark={onMark ? () => onMark(i) : undefined}
            onRowPress={onRowPress ? () => onRowPress(i) : undefined}
          />
        ))}
      </View>
      {footer}
    </View>
  );
}

interface PrayerRowProps {
  prayer: PrayerLogItem;
  divider: boolean;
  /** Missing when the log is read-only (no onMark). */
  onMark?: () => void;
  onRowPress?: () => void;
}

function PrayerRow({ prayer, divider, onMark, onRowPress }: PrayerRowProps) {
  const styles = useStyles();
  const { status } = prayer;
  const upcoming = status === 'upcoming';
  const logged = status === 'prayed' || status === 'later' || status === 'madeUp';
  const spoken = prayer.note ?? PRAYER_STATUS_SPOKEN[status];
  // An upcoming prayer says so with its dot and its time; the word is for screen readers
  const said = upcoming ? null : (prayer.note ?? PRAYER_STATUS_TEXT[status]);
  return (
    <CheckRow
      state={markState(prayer)}
      markLabel={`${prayer.name}: ${spoken}`}
      markHint={MARK_HINT[status]}
      onMark={onMark}
      onPress={onRowPress}
      pressLabel={`${prayer.name}, ${prayer.time}, ${spoken}`}
      disabled={upcoming}
      divider={divider}
      sacred
    >
      <View style={styles.text}>
        <View style={styles.nameLine}>
          <Text style={[styles.name, upcoming && styles.nameUpcoming]}>{prayer.name}</Text>
          {prayer.arabic ? (
            <Text variant="arabicInline" color="inkMuted" style={styles.arabic}>
              {prayer.arabic}
            </Text>
          ) : null}
        </View>
        {said ? (
          <Text variant="caption" color={logged || prayer.due ? 'accentInk' : 'inkMuted'}>
            {said}
          </Text>
        ) : null}
      </View>
      <Text tabular style={styles.time}>
        {prayer.time}
      </Text>
    </CheckRow>
  );
}

const useStyles = makeStyles((t) => ({
  list: {
    alignSelf: 'stretch',
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.line,
    borderRadius: t.radius.md,
    overflow: 'hidden',
  },
  // Whatever sits over the rows in the same card (Today: the day's arc)
  head: { borderBottomWidth: 1, borderBottomColor: t.colors.line },
  text: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.space[2] },
  // 16/24 in 600; upcoming names drop to ink-muted 500.
  name: { fontFamily: fontFace('sans', 600) },
  nameUpcoming: { fontFamily: fontFace('sans', 500), color: t.colors.inkMuted },
  arabic: { fontSize: AR_TEXT, lineHeight: AR_LINE },
  time: {
    fontSize: TIME_TEXT,
    lineHeight: TIME_LINE,
    fontFamily: fontFace('sans', typeStyles.body.fontWeight),
    color: t.colors.inkMuted,
  },
}));
