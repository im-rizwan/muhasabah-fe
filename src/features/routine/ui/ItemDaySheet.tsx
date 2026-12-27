import { useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { CheckRow } from '@/components/ui/CheckRow';
import { Chip } from '@/components/ui/Chip';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import type { RoutineItem } from '@/api/routine';
import { CountRow, SheetCaption } from '@/features/shared/FormParts';
import { countHaptic, DhikrCounter } from '@/features/worship/ui/DhikrCounter';
import type { DayCredit } from '../credit';
import { amountWords, COUNT, isSimple, MAX_SIZE, number, progressWords, sizeLabel, stepOf, unitNoun } from '../logic';

/** What a day holds for an item, as it is being changed: on top of what was logged elsewhere. */
export interface DayTick {
  amount: number;
  steps: string[];
}

export interface ItemDaySheetProps {
  visible: boolean;
  /** Null once it has closed. */
  item: RoutineItem | null;
  credit: DayCredit | null;
  /** "Today", or the past day it is for. */
  dayLabel: string;
  /** What is ticked here already (the entry's own amount and steps). */
  ticked: DayTick;
  /** Arabic of each dhikr type, from the API. */
  arabicOf: (refId: string | null) => string | null;
  onTick: (tick: DayTick) => void;
  onEdit: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** How long after the last tap a count is saved by itself, so nothing is lost if the app goes away. */
const SAVE_AFTER_MS = 900;

/**
 * One thing in the routine, on one day: count it, add to it, or tick its list
 * off one by one. There is nothing to save: what you do here is kept as you go.
 */
export function ItemDaySheet({ visible, item, credit, dayLabel, ticked, arabicOf, onTick, onEdit, onClose, onClosed }: ItemDaySheetProps) {
  const styles = useStyles();
  const [tick, setTick] = useState<DayTick>(ticked);
  const unsaved = useRef<DayTick | null>(null);
  const save = useRef(onTick);
  save.current = onTick;

  /** The day as this sheet last knew it, before what is unsaved here. */
  const base = useRef<DayTick>(ticked);

  const flush = () => {
    if (unsaved.current) {
      base.current = unsaved.current;
      save.current(unsaved.current);
    }
    unsaved.current = null;
  };
  useEffect(() => {
    if (!visible) flush();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  // What's on the day, when it opens and whenever that changes under it (the day read after a cold
  // start, a count from another device): what was counted here since is added on top, never lost
  const known = JSON.stringify(ticked);
  useEffect(() => {
    if (!visible) return;
    const from = base.current;
    base.current = ticked;
    if (!unsaved.current) return setTick(ticked);
    const mine = unsaved.current;
    const next: DayTick = {
      amount: Math.max(0, ticked.amount + mine.amount - from.amount),
      steps: [...new Set([...ticked.steps.filter((s) => mine.steps.includes(s) || !from.steps.includes(s)), ...mine.steps.filter((s) => !from.steps.includes(s))])],
    };
    unsaved.current = next;
    setTick(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, known]);
  useEffect(() => {
    if (!unsaved.current) return;
    const timer = setTimeout(flush, SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [tick]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && flush());
    return () => {
      sub.remove();
      flush();
    };
  }, []);

  const change = (next: DayTick) => {
    unsaved.current = next;
    setTick(next);
  };

  if (!item || !credit) return <Sheet visible={visible} title="" onClose={onClose} onClosed={onClosed} />;

  const { span, logged } = credit;
  const list = span.unit === 'STEPS';
  // Steps logged elsewhere are done, whatever is ticked here
  const ownSteps = new Set(tick.steps);
  const elsewhere = list ? credit.steps.filter((id) => !ticked.steps.includes(id)) : [];
  const doneSteps = new Set([...tick.steps, ...elsewhere]);
  const amount = list ? doneSteps.size : logged + tick.amount;
  const kept = amount >= span.target;
  const now = { span, amount, target: span.target };

  const setAmount = (total: number) => change({ amount: Math.max(0, total - logged), steps: [] });
  const markAll = () => (list ? change({ amount: 0, steps: span.steps.map((s) => s.id) }) : setAmount(Math.max(amount, span.target)));
  const clear = () => change({ amount: 0, steps: [] });
  const counted = span.unit === 'COUNT' && item.kind === 'DHIKR';
  const night = item.kind === 'SLEEP' && span.unit === 'MINUTES';
  const step = night ? 15 : stepOf(span.unit, 0);
  const own = list ? tick.steps.length : tick.amount;

  return (
    <Sheet
      visible={visible}
      solid
      size={list || counted ? 'large' : 'content'}
      title={item.name}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={() => (kept ? onClose() : (markAll(), onClose()))}>
            {kept ? 'Done' : list ? 'Mark them all done' : isSimple(span) ? 'Mark it done' : `Mark ${amountWords(span, span.target)} done`}
          </Button>
          {own > 0 ? (
            <Button variant="quiet" size="lg" block onPress={clear}>
              Clear what’s ticked here
            </Button>
          ) : null}
          <Button variant="quiet" size="lg" block onPress={onEdit}>
            Change its size or days
          </Button>
        </>
      }
    >
      <SheetCaption>{[dayLabel, isSimple(span) ? (kept ? 'Done' : 'Not done yet') : progressWords(now)].filter(Boolean).join(' · ')}</SheetCaption>

      {list ? (
        <View style={styles.card} accessibilityRole="list" accessibilityLabel={item.name}>
          {span.steps.map((s, i) => {
            const on = doneSteps.has(s.id);
            const fixed = elsewhere.includes(s.id);
            const arabic = arabicOf(s.refId);
            return (
              <CheckRow
                key={s.id}
                state={on ? 'done' : 'open'}
                markLabel={`${s.name}, ${amountWords(COUNT, s.count)}: ${on ? 'Done' : 'Not yet'}`}
                onMark={fixed ? undefined : () => change({ amount: 0, steps: ownSteps.has(s.id) ? tick.steps.filter((x) => x !== s.id) : [...tick.steps, s.id] })}
                divider={i > 0}
              >
                <View style={styles.words}>
                  {arabic ? <Text variant="arabicInline">{arabic}</Text> : null}
                  <Text color={on ? 'inkMuted' : 'ink'}>{s.name}</Text>
                  <Text variant="caption" color="inkMuted">
                    {fixed ? `${amountWords(COUNT, s.count)} · from your dhikr` : amountWords(COUNT, s.count)}
                  </Text>
                </View>
              </CheckRow>
            );
          })}
        </View>
      ) : counted ? (
        <>
          <DhikrCounter
            count={amount}
            goal={span.target}
            name={item.name}
            arabicText={arabicOf(item.refId)}
            onCount={() => {
              // From what stands, not from what is drawn: quick taps can land before a slow phone has drawn the first
              const next = logged + (unsaved.current?.amount ?? tick.amount) + 1;
              countHaptic(next, span.target);
              setAmount(next);
            }}
          />
          <View style={styles.chips}>
            {[10, 33, 100].map((n) => (
              <Chip key={n} selected={false} onChange={() => setAmount(Math.min(MAX_SIZE, amount + n))} accessibilityLabel={`Add ${n}`}>
                {`+${n}`}
              </Chip>
            ))}
          </View>
        </>
      ) : isSimple(span) ? null : (
        <CountRow label={amountWords(span, amount)} caption={logged > 0 ? `${amountWords(span, logged)} logged already` : `Your size: ${night ? amountWords(span, span.target) : number(span.target)}`}>
          <Stepper
            label={unitNoun(span, 2)}
            value={amount}
            min={logged}
            max={MAX_SIZE}
            step={step}
            unit={unitNoun(span, 1)}
            unitPlural={unitNoun(span, 2)}
            onChange={setAmount}
            typed
            format={night ? (n) => (n ? sizeLabel('SLEEP', n) : '0') : undefined}
          />
        </CountRow>
      )}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2], justifyContent: 'center' },
}));
