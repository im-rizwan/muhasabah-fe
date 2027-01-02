import { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { CheckRow } from '@/components/ui/CheckRow';
import { GlideRow } from '@/components/glide/GlideRow';
import { Chip } from '@/components/ui/Chip';
import { ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import type { CustomItem } from '@/api/lists';
import { goBackOr } from '@/features/navigation';
import { useList } from '@/features/lists/queries';
import { today } from '@/features/shared/dates';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { makeStyles } from '@/theme';
import { toast } from '@/components/ui/Toast';
import { uuid } from '@/utils/uuid';
import { cleanName, draftOfFirst, draftOfStarter, draftWords, settleFirst, type ItemDraft } from '../draft';
import { useRoutine } from '../queries';
import { FIRST_GROUPS, FIRST_STARTERS, PERIODS, type Period, type Starter } from '../starters';
import { useAddFromDraft } from '../useAddFromDraft';
import { AddSheet } from './AddSheet';
import { useDraftSheets } from './useDraftSheets';

/** More than this on day one, and a word about starting smaller. */
const PLENTY = 3;
/** Above this text size the row keeps its room for the name; the arrow still says it opens. */
const ROOMY_TEXT = 1.3;

/** What both first pages say under their title. */
export const START_WORDS = 'Tick one to three things you could keep even on a hard day. Press one to set how much and which days, or add your own.';

export interface StartRoutineProps {
  /** Called once it's chosen (or skipped). */
  onDone: () => void;
}

/** A thing on the page: one of the suggestions (its key is the starter's id), or one they added. */
interface Row {
  key: string;
  starter: Starter;
}

/**
 * Choosing a first routine: tick one to three small things, or press one to
 * make it yours (its name, size, unit, days and time) and add anything else.
 * Each starts at a small size. Its content, for Plan's own page and the last
 * step of getting started.
 */
export function useStartRoutine({ onDone }: StartRoutineProps) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const routine = useRoutine();
  const flow = useSheetFlow<'add' | 'item' | 'ref' | 'step'>();
  const { draft, setDraft, sheets } = useDraftSheets(flow, true);
  const fromDraft = useAddFromDraft();
  const dhikr = useList('dhikr-types');
  const prayers = useList('other-prayer-types');
  const lists = useMemo(() => [...(dhikr.data ?? []), ...(prayers.data ?? [])], [dhikr.data, prayers.data]);
  const [chosen, setChosen] = useState<string[]>([]);
  /** The ones set up by hand; the rest are as suggested. */
  const [made, setMade] = useState<Record<string, ItemDraft>>({});
  const [added, setAdded] = useState<Row[]>([]);
  /** The one being set up, and whether it can be left out: as it was when the sheet opened, so its buttons don't move as it closes. */
  const [open, setOpen] = useState<(Row & { there: boolean }) | null>(null);
  const [period, setPeriod] = useState<Period>('month');
  // Witr or Istighfar count by themselves once their own list is in: a press before then waits for it
  const settled = [dhikr, prayers].every((q) => q.data !== undefined || q.isError || q.fetchStatus === 'paused');
  const [waiting, setWaiting] = useState(false);
  const items = useMemo(() => routine.data ?? [], [routine.data]);
  const has = new Set(items.filter((i) => !i.archivedAt).map((i) => i.name));
  const hasPrayers = items.some((i) => i.kind === 'PRAYERS' && !i.archivedAt);
  const offered = (s: Starter) => !has.has(s.title) && !(s.kind === 'PRAYERS' && hasPrayers);

  const rows: Row[] = [...FIRST_STARTERS.filter(offered).map((s) => ({ key: s.id, starter: s })), ...added];
  const picked = rows.filter((r) => chosen.includes(r.key));

  function start() {
    // Everything unticked again while it waited
    if (!picked.length) return setWaiting(false);
    if (!settled && picked.some((r) => r.starter.refName && !made[r.key]?.refChosen)) return setWaiting(true);
    setWaiting(false);
    picked.forEach((r, after) => {
      const own = made[r.key];
      const ready = own ? settleFirst(own, r.starter, lists) : draftOfFirst(r.starter, lists, period);
      fromDraft.add({ ...ready, period }, items, today(), { after, toast: null });
    });
    toast.show({ message: 'Your routine is on Today. Bismillah', icon: 'check' });
    onDone();
  }
  useEffect(() => {
    if (waiting && settled) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, settled]);

  const toggle = (key: string) => setChosen((c) => (c.includes(key) ? c.filter((x) => x !== key) : [...c, key]));

  function setUp(row: Row) {
    setDraft(made[row.key] ?? draftOfStarter(row.starter, lists));
    setOpen({ ...row, there: chosen.includes(row.key) || added.some((r) => r.key === row.key) });
    flow.show('item');
  }

  /** From "Add something else": a suggestion not ticked yet is its own row on the page; anything else is a new one. */
  function choose(starter: Starter, own: readonly CustomItem[]) {
    const onPage = starter.first && offered(starter) && (starter.kind === 'PRAYERS' || !chosen.includes(starter.id));
    const row = { key: onPage ? starter.id : `${starter.id}-${uuid()}`, starter };
    setDraft(made[row.key] ?? draftOfStarter(starter, own));
    setOpen({ ...row, there: chosen.includes(row.key) });
    flow.swap('item');
  }

  function keep() {
    flow.close();
    if (!open) return;
    setMade((m) => ({ ...m, [open.key]: { ...draft, name: cleanName(draft.name) } }));
    if (!rows.some((r) => r.key === open.key)) setAdded((a) => [...a, { key: open.key, starter: open.starter }]);
    setChosen((c) => (c.includes(open.key) ? c : [...c, open.key]));
  }

  function leaveOut() {
    flow.close();
    if (!open) return;
    setChosen((c) => c.filter((x) => x !== open.key));
    setAdded((a) => a.filter((r) => r.key !== open.key));
    setMade(({ [open.key]: _gone, ...rest }) => rest);
  }

  const row = (r: Row, i: number) => {
    const on = chosen.includes(r.key);
    const own = made[r.key];
    const title = own?.name ?? r.starter.title;
    const words = own || on ? draftWords(own ?? draftOfStarter(r.starter, lists)) : r.starter.hint;
    return (
      <CheckRow
        key={r.key}
        state={on ? 'done' : 'open'}
        markLabel={`${title}, ${words}`}
        onMark={() => toggle(r.key)}
        onPress={() => setUp(r)}
        pressLabel={`Set up ${title}, ${words}`}
        divider={i > 0}
      >
        <View style={styles.words}>
          <Text>{title}</Text>
          <Text variant="caption" color="inkMuted">
            {words}
          </Text>
        </View>
        {on && fontScale <= ROOMY_TEXT ? (
          <Text variant="label" color="accentInk">
            Change
          </Text>
        ) : null}
      </CheckRow>
    );
  };

  const n = picked.length;
  return {
    count: n,
    waiting,
    start,
    startLabel: n === 0 ? 'Choose at least one' : n === 1 ? 'Start with this one' : `Start with these ${n}`,
    content: (
      <>
        {FIRST_GROUPS.map((g) => {
          const shown = g.starters.filter(offered);
          return shown.length ? (
            <View key={g.title} style={styles.section}>
              <SectionTitle>{g.title}</SectionTitle>
              <View style={styles.card} accessibilityRole="list" accessibilityLabel={g.title}>
                {shown.map((s, i) => row({ key: s.id, starter: s }, i))}
              </View>
            </View>
          ) : null;
        })}
        <View style={styles.section}>
          <SectionTitle>Your own</SectionTitle>
          <View style={styles.card} accessibilityRole="list" accessibilityLabel="Your own">
            {added.map(row)}
            <ListRow
              icon="plus"
              title="Add something else"
              subtitle="Your own dhikr, a workout, any habit"
              tone="action"
              onPress={() => flow.show('add')}
              divider={added.length > 0}
            />
          </View>
        </View>
        {n > PLENTY ? (
          <Notice icon="intention" title={`${n} is a lot to begin with`}>
            You can. Many people find three easier to hold on to, and add the rest once those feel natural.
          </Notice>
        ) : null}
        <View style={styles.section}>
          <SectionTitle>Try it for</SectionTitle>
          <GlideRow label="Try it for" style={styles.chips}>
            {PERIODS.map((p) => (
              <Chip key={p.value} selected={period === p.value} onChange={() => setPeriod(p.value)}>
                {p.label}
              </Chip>
            ))}
          </GlideRow>
          <Text variant="caption" color="inkMuted">
            {period === 'none' ? 'It stays as it is until you change it.' : 'At the end you see how it went, and choose what comes next.'}
          </Text>
        </View>
        <AddSheet visible={flow.is('add')} items={items} onChoose={choose} onClose={flow.close} onClosed={flow.onClosed} />
        {sheets({ savedName: '', onSave: keep, inList: { onLeaveOut: open?.there ? leaveOut : undefined } })}
      </>
    ),
  };
}

/** /plan/start */
export function StartScreen() {
  const back = () => goBackOr('/plan?section=routine');
  const routine = useStartRoutine({ onDone: () => goBackOr('/today') });
  return (
    <SettingsScreen
      backLabel="Plan"
      onBack={back}
      title="Start small"
      body={START_WORDS}
      footer={
        <Button variant="primary" size="lg" block disabled={routine.count === 0} loading={routine.waiting} onPress={routine.start}>
          {routine.startLabel}
        </Button>
      }
    >
      {routine.content}
    </SettingsScreen>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  words: { flex: 1, minWidth: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
