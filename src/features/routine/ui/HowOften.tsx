import { Pressable, View } from 'react-native';
import { format } from 'date-fns';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Stepper } from '@/components/ui/Stepper';
import { Text } from '@/components/ui/Text';
import { ariaToggle } from '@/components/web/aria';
import { CountRow } from '@/features/shared/FormParts';
import { fromDay, shiftDay, today as todayOf, weekStart, type Day } from '@/features/shared/dates';
import { hijriMonthName } from '@/features/shared/hijri';
<<<<<<< HEAD
import { fallsOn, MOST_BETWEEN, nextDays } from '@/ledger/falls';
import { islamicDay } from '@/ledger/islamic';
import { makeStyles } from '@/theme';
import { haptics } from '@/utils/haptics';
import { EVERY_DAY, everyWords, NO_FAST, WEEK, weeklyWords, WHITE_DAYS, type When } from '../logic';
=======
import { fallsOn, leftOut, MOST_BETWEEN, nextDays } from '@/ledger/falls';
import { islamicDay } from '@/ledger/islamic';
import { makeStyles } from '@/theme';
import { haptics } from '@/utils/haptics';
import { EVERY_DAY, everyWords, WEEK, weeklyWords, WHITE_DAYS, type When } from '../logic';
>>>>>>> feat/own-lists
import { WeekdayPicker } from './WeekdayPicker';

export type Way = 'days' | 'week' | 'every' | 'month';
const WAYS: { value: Way; label: string }[] = [
  { value: 'days', label: 'Days of the week' },
  { value: 'week', label: 'Times a week' },
  { value: 'every', label: 'Every few days' },
  { value: 'month', label: 'Dates in the month' },
];
const wayOf = (when: When): Way => (when.perWeek ? 'week' : when.every ? 'every' : when.month ? 'month' : 'days');

const CALENDARS = [
  { value: 'ISLAMIC' as const, label: 'Islamic month' },
  { value: 'CALENDAR' as const, label: 'Calendar month' },
];
const WEEKS_SHOWN = 4;

export interface HowOftenProps {
  value: When | null;
  onChange: (when: When | null) => void;
  /** Which ways are offered; all four by default. */
  ways?: readonly Way[];
  /** Another way beside them: on no days of its own. `null` as a value is that. */
  never?: string;
<<<<<<< HEAD
  /** It is a fast: the days no one fasts are left out by themselves. */
=======
  /** It is a fast: Eid is left out by itself. */
>>>>>>> feat/own-lists
  fast?: boolean;
}

/** On which days something falls: days of the week, so many a week, every few days, or dates in the month. */
export function HowOften({ value, onChange, ways, never, fast = false }: HowOftenProps) {
  const styles = useStyles();
  const way = value && wayOf(value);
  const today = todayOf();
<<<<<<< HEAD
  const month = (m: Omit<NonNullable<When['month']>, 'not'>) => onChange({ days: [...EVERY_DAY], month: { ...m, ...(fast && m.of === 'ISLAMIC' ? { not: [...NO_FAST] } : null) } });
=======
  const month = (m: NonNullable<When['month']>) => onChange({ days: [...EVERY_DAY], month: m });
>>>>>>> feat/own-lists

  function choose(next: Way) {
    if (next === way) return;
    if (next === 'days') onChange({ days: [...EVERY_DAY] });
    else if (next === 'week') onChange({ days: [...EVERY_DAY], perWeek: 3 });
    else if (next === 'every') onChange({ days: [...EVERY_DAY], every: { days: 2, from: today } });
    else month({ of: 'ISLAMIC', on: fast ? [...WHITE_DAYS] : [1] });
  }

  return (
    <View style={styles.all}>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="How often">
        {never ? (
          <Chip selected={!value} onChange={() => value && onChange(null)}>
            {never}
          </Chip>
        ) : null}
        {WAYS.filter((w) => !ways || ways.includes(w.value)).map((w) => (
          <Chip key={w.value} selected={way === w.value} onChange={() => choose(w.value)}>
            {w.label}
          </Chip>
        ))}
      </View>
      {!value ? null : way === 'week' ? (
        <>
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Times a week">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Chip key={n} selected={value.perWeek === n} onChange={() => onChange({ days: [...EVERY_DAY], perWeek: n })} accessibilityLabel={weeklyWords(n)}>
                {String(n)}
              </Chip>
            ))}
          </View>
          <Text variant="caption" color="inkMuted">
            On whichever days suit you. A week begins on Monday.
          </Text>
        </>
      ) : way === 'every' ? (
<<<<<<< HEAD
        <Every every={value.every!} today={today} onChange={(every) => onChange({ days: [...EVERY_DAY], every })} />
=======
        <Every every={value.every!} fast={fast} today={today} onChange={(every) => onChange({ days: [...EVERY_DAY], every })} />
>>>>>>> feat/own-lists
      ) : way === 'month' ? (
        <InMonth month={value.month!} fast={fast} today={today} onChange={month} />
      ) : (
        <>
          <WeekdayPicker label="On which days" days={value.days} onChange={(days) => onChange({ days })} />
          {value.days.length < 7 ? (
            <Button variant="quiet" size="sm" onPress={() => onChange({ days: [...EVERY_DAY] })}>
              Every day
            </Button>
          ) : null}
        </>
      )}
<<<<<<< HEAD
=======
      {fast ? (
        <Text variant="caption" color="inkMuted">
          Both Eids and the three days after Eid al-Adha are left out, with one day more for where the moon is later. They never count as missed.
        </Text>
      ) : null}
>>>>>>> feat/own-lists
    </View>
  );
}

<<<<<<< HEAD
function Every({ every, today, onChange }: { every: NonNullable<When['every']>; today: Day; onChange: (every: NonNullable<When['every']>) => void }) {
=======
function Every({ every, fast, today, onChange }: { every: NonNullable<When['every']>; fast: boolean; today: Day; onChange: (every: NonNullable<When['every']>) => void }) {
>>>>>>> feat/own-lists
  const styles = useStyles();
  const first = weekStart(today);
  const days = Array.from({ length: WEEKS_SHOWN * 7 }, (_, i) => shiftDay(first, i));
  return (
    <>
      <CountRow label={everyWords(every.days)} caption="Press the number to type it">
        <Stepper label="Days between" value={every.days} min={2} max={MOST_BETWEEN} typed unit="day" onChange={(n) => onChange({ ...every, days: n })} />
      </CountRow>
      <View style={styles.weeks}>
        <View style={styles.weekRow} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {WEEK.map((w) => (
            <Text key={w.day} variant="caption" color="inkMuted" align="center" maxFontSizeMultiplier={1.4} style={styles.cell}>
              {w.letter}
            </Text>
          ))}
        </View>
        {Array.from({ length: WEEKS_SHOWN }, (_, w) => (
          <View key={w} style={styles.weekRow}>
            {days.slice(w * 7, w * 7 + 7).map((day) => {
              const past = day < today;
<<<<<<< HEAD
              const on = !past && fallsOn({ days: [], every }, day);
=======
              const on = !past && fallsOn({ days: [], every }, day) && !(fast && leftOut('FASTING', day));
>>>>>>> feat/own-lists
              const words = format(fromDay(day), 'EEEE d MMMM');
              return (
                <Pressable
                  key={day}
                  disabled={past}
                  onPress={() => {
                    haptics.selection();
                    onChange({ ...every, from: day });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${words}${day === today ? ', today' : ''}${on ? ', on' : ''}`}
                  accessibilityHint="Counts from this day"
                  style={[styles.cell, styles.target]}
                >
                  <View style={[styles.dot, day === today && styles.today, on && styles.on]}>
                    <Text variant="caption" align="center" tabular maxFontSizeMultiplier={1.4} color={on ? 'onAccent' : past ? 'inkDisabled' : 'inkMuted'}>
                      {String(Number(day.slice(8)))}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <Text variant="caption" color="inkMuted">
        Press a day to count from it.
      </Text>
    </>
  );
}

const islamicWords = (day: Day) => {
  const h = islamicDay(day);
  return `${h.day} ${hijriMonthName(h.month)}`;
};

function InMonth({ month, fast, today, onChange }: { month: NonNullable<When['month']>; fast: boolean; today: Day; onChange: (month: { of: 'ISLAMIC' | 'CALENDAR'; on: number[] }) => void }) {
  const styles = useStyles();
  const islamic = month.of === 'ISLAMIC';
  const last = islamic ? 30 : 31;
  const on = [...month.on];
  const white = islamic && on.length === 3 && WHITE_DAYS.every((d) => on.includes(d));
<<<<<<< HEAD
  const next = on.length ? nextDays({ days: [], month }, today, 3) : [];
=======
  const next = on.length ? nextDays({ days: [], month }, today, 3, fast ? 'FASTING' : undefined) : [];
>>>>>>> feat/own-lists
  return (
    <>
      <SegmentedControl block label="Which month" options={CALENDARS} value={month.of} onChange={(of) => onChange({ of, on: of === 'ISLAMIC' ? on.filter((d) => d <= 30) : on })} />
      {islamic ? (
        <View style={styles.chips}>
          <Chip selected={white} onChange={() => onChange({ of: 'ISLAMIC', on: white ? [] : [...WHITE_DAYS] })}>
            The white days: 13, 14, 15
          </Chip>
        </View>
      ) : null}
      <View style={styles.weeks} role="group" accessibilityLabel="On which dates">
        {Array.from({ length: Math.ceil(last / 7) }, (_, w) => (
          <View key={w} style={styles.weekRow}>
            {Array.from({ length: 7 }, (_u, i) => w * 7 + i + 1).map((date) => {
              const chosen = on.includes(date);
              return date > last ? (
                <View key={date} style={styles.cell} />
              ) : (
                <Pressable
                  key={date}
                  accessibilityRole="togglebutton"
                  accessibilityLabel={String(date)}
                  accessibilityState={{ checked: chosen }}
                  {...ariaToggle(chosen)}
                  onPress={() => {
                    haptics.selection();
                    onChange({ of: month.of, on: chosen ? on.filter((d) => d !== date) : [...on, date].sort((a, b) => a - b) });
                  }}
                  style={[styles.cell, styles.target]}
                >
                  <View style={[styles.dot, styles.date, chosen && styles.on]}>
                    <Text variant="caption" align="center" tabular maxFontSizeMultiplier={1.4} color={chosen ? 'onAccent' : 'ink'}>
                      {String(date)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {next.length ? (
        <Text variant="caption" color="accentInk">
          {`Next: ${next.map((d) => format(fromDay(d), 'd MMMM') + (islamic ? ` (${islamicWords(d)})` : '')).join(', ')}`}
        </Text>
      ) : null}
      {islamic ? (
        <Text variant="caption" color="inkMuted">
<<<<<<< HEAD
          {`By a calculated calendar, which can be a day apart from the moon where you live.${fast ? ' Eid days, and the three days after Eid al-Adha, are left out.' : ''}`}
=======
          By a calculated calendar, which can be a day apart from the moon where you live.
>>>>>>> feat/own-lists
        </Text>
      ) : on.some((d) => d > 28) ? (
        <Text variant="caption" color="inkMuted">
          In a shorter month it falls on the last day.
        </Text>
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  all: { gap: t.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  weeks: { maxWidth: 400, paddingVertical: t.space[1] },
  weekRow: { flexDirection: 'row' },
  cell: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  target: { minHeight: t.size.controlMd, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 34, height: 34, borderRadius: t.radius.full, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  date: { borderColor: t.colors.line, backgroundColor: t.colors.surfaceRaised },
  today: { borderColor: t.colors.lineStrong },
  on: { backgroundColor: t.colors.accent, borderColor: t.colors.accent },
}));
