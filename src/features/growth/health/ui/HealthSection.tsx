import { format } from 'date-fns';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { EmptyState } from '@/components/ui/EmptyState';
import { QuickLog } from '@/components/ui/QuickLog';
import { StatCard } from '@/components/ui/StatCard';
import { dayOf, FITNESS_UNITS, type FitnessLog, type FitrahLog, type NutritionLog, type ReferenceRow, type SleepLog } from '@/api/growth';
import { useOfflineMutation, type ConfirmToast, type OfflineMutation } from '@/sync';
import type { ClearVars, UpdateVars } from '../../shared/logMutations';
import { makeStyles } from '@/theme';
import type { GrowthSectionProps } from '../../sections';
import { AddItemSheet } from '../../shared/AddItemSheet';
import { ChoiceSheet } from '../../shared/ChoiceSheet';
import { monthName, monthOf, shiftDay, today, type Day } from '@/features/shared/dates';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { formatTotal, pickerItems } from '../../shared/format';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { DiaryList } from '@/features/shared/DiaryList';
import { MonthHistory, useMonthPaging } from '@/features/shared/MonthHistory';
import { useDelayed } from '@/features/shared/useDelayed';
import { resolveId, resolveItems, useServerIds } from '../../shared/useServerIds';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { useGrowthList } from '../../study/queries';
import {
  bedDayFor,
  fromIso,
  healthGroups,
  minutesBetween,
  minutesMovedThisMonth,
  nightMinutes,
  rowText,
  sleepError,
  sleepLoggedToast,
  toIso,
  UNIT_LABELS,
  type HealthRow,
  type LocalTime,
} from '../logic';
import { fitrahMutations, foodMutations, moveMutations, sleepMutations, type FitrahVars, type FoodVars, type MoveVars, type SleepVars } from '../mutations';
import { useFitnessLogs, useFitrahLogs, useIntensities, useNightsLogged, useNutritionLogs, useSleepLogs } from '../queries';
import { FitrahSheet, FoodSheet, MoveSheet, SleepSheet, type FitrahDraft, type FoodDraft, type MoveDraft, type SleepDraft } from './HealthSheets';
import { SleepTimeSheet } from './SleepTimeSheet';

type Sheets =
  | 'sleep'
  | 'bed'
  | 'wake'
  | 'wakeDay'
  | 'move'
  | 'food'
  | 'fitrah'
  | 'day'
  | 'unit'
  | 'addActivity'
  | 'addFood'
  | 'addPractice';

type LogSheet = 'move' | 'food' | 'fitrah';

/** One kind of log's three writes, as a screen holds them. */
interface LogHooks<V> {
  create: OfflineMutation<V>;
  update: OfflineMutation<UpdateVars<V>>;
  clear: OfflineMutation<ClearVars>;
}

/** HL-Health's four tiles (no icon for food or fitrah yet: health and check, flows/10). */
export const HEALTH_TILES = [
  { id: 'sleep', icon: 'sleep', label: 'Sleep' },
  { id: 'move', icon: 'fitness', label: 'Move' },
  { id: 'food', icon: 'health', label: 'Food' },
  { id: 'fitrah', icon: 'check', label: 'Fitrah' },
] as const;

type Tile = (typeof HEALTH_TILES)[number]['id'];
const isTile = (v: unknown): v is Tile => HEALTH_TILES.some((t) => t.id === v);

// Shorter than this is a nap: it doesn't say when they usually go to bed
const MAIN_SLEEP_MINS = 180;

/**
 * A new sleep, filled in with what it most likely is: the latest night that has
 * ended, at the times of the newest one logged (or 22:30 to 5:30), naps aside.
 * Up before that wake-up has come round: they woke now. With that night logged
 * already it's a nap: the last hour, or since they woke. For a day gone by,
 * the night that ended that morning.
 */
export function newSleepDraft(logs: SleepLog[] | undefined = [], now: Date = new Date(), forDay: Day = today(now)): SleepDraft {
  const usual = logs.find((l) => nightMinutes(l) >= MAIN_SLEEP_MINS);
  const bedTime = usual ? fromIso(usual.bedtime).time : '22:30';
  const wakeTime = usual ? fromIso(usual.wakeupTime).time : '05:30';
  if (forDay < today(now)) {
    return { id: null, prevDate: null, bed: { day: bedDayFor(forDay, bedTime, wakeTime), time: bedTime }, wake: { day: forDay, time: wakeTime }, quality: null, notes: '' };
  }
  const nowAt: LocalTime = { day: today(now), time: format(now, 'HH:mm') };
  const nights = nowAt.time >= bedTime ? [nowAt.day, shiftDay(nowAt.day, -1)] : [shiftDay(nowAt.day, -1), shiftDay(nowAt.day, -2)];
  // The last time that bed time came round, unless they'd only just have gone to bed: then the night before
  const [bed, wake] = nights.map((day): [LocalTime, LocalTime] => {
    const from = { day, time: bedTime };
    const to = { day: wakeTime > bedTime ? day : shiftDay(day, 1), time: wakeTime };
    return [from, minutesBetween(to, nowAt) >= 0 ? to : nowAt];
  }).find(([from, to]) => to !== nowAt || minutesBetween(from, to) >= MAIN_SLEEP_MINS)!;
  const night: SleepDraft = { id: null, prevDate: null, bed, wake, quality: null, notes: '' };
  if (!sleepError(bed, wake, logs)) return night;
  const woke = Math.max(...logs.map((l) => new Date(l.wakeupTime).getTime()).filter((t) => t <= now.getTime()));
  // Early on, with nothing logged since yesterday, an hour isn't the likely answer: they choose the times
  if (nowAt.time < '12:00' && fromIso(new Date(woke).toISOString()).day !== nowAt.day) return night;
  const nap: SleepDraft = { ...night, bed: fromIso(new Date(Math.max(now.getTime() - 60 * 60_000, woke)).toISOString()), wake: nowAt };
  return sleepError(nap.bed, nap.wake, logs) ? night : nap;
}

const sleepDraftOf = (l: SleepLog): SleepDraft => ({
  id: l.id,
  prevDate: dayOf(l.date),
  bed: fromIso(l.bedtime),
  wake: fromIso(l.wakeupTime),
  quality: l.sleepQuality,
  notes: l.notes ?? '',
});

const sleepVarsOf = (d: SleepDraft): SleepVars => ({
  bedtime: toIso(d.bed),
  wakeupTime: toIso(d.wake),
  sleepQuality: d.quality,
  date: d.wake.day,
  notes: d.notes.trim() || null,
});

const intensityName = (rows: ReferenceRow[] | undefined, id: string | null) => rows?.find((r) => r.id === id)?.name as MoveDraft['intensity'] | undefined;

const moveDraftOf = (l: FitnessLog): MoveDraft => ({
  id: l.id,
  prevDate: dayOf(l.date),
  activityId: l.fitnessActivityId,
  activityName: l.fitnessActivity?.name ?? '',
  intensity: (l.fitnessIntensity?.name as MoveDraft['intensity'] | undefined) ?? 'MEDIUM',
  quantity: l.quantity,
  unit: l.quantityUnit ?? 'minutes',
  date: dayOf(l.date),
  notes: l.notes ?? '',
});

const foodDraftOf = (l: NutritionLog): FoodDraft => ({
  id: l.id,
  prevDate: dayOf(l.date),
  foodId: l.nutritionFoodId,
  foodName: l.nutritionFood?.name ?? '',
  quantity: l.quantity ?? '',
  date: dayOf(l.date),
  notes: l.notes ?? '',
});

const fitrahDraftOf = (l: FitrahLog): FitrahDraft => ({
  id: l.id,
  prevDate: dayOf(l.date),
  practices: l.practices.map((p) => ({ id: p.practice?.id ?? p.practiceId ?? '', name: p.practice?.name ?? '' })),
  date: dayOf(l.date),
  notes: l.notes ?? '',
});

const foodVarsOf = (d: FoodDraft): FoodVars => ({
  nutritionFoodId: d.foodId!,
  foodName: d.foodName,
  quantity: d.quantity.trim() || null,
  date: d.date,
  notes: d.notes.trim() || null,
});

const fitrahVarsOf = (d: FitrahDraft): FitrahVars => ({ practices: d.practices, date: d.date, notes: d.notes.trim() || null });

/**
 * Growth › Health (HL-Health, -empty, -loading, HL-Logged, HL-Offline): time
 * moved this month and nights logged (cumulative, no targets), four tiles to
 * log, then one row per thing logged, newest day first. Rows open the sheet
 * they were made with. Takes `startLogging` = sleep, move, food or fitrah.
 */
export function HealthSection({ startLogging, startDay, onStarted, own }: GrowthSectionProps) {
  const styles = useStyles();
  const flow = useSheetFlow<Sheets>();
  const sleep = useSleepLogs();
  const fitness = useFitnessLogs();
  const nutrition = useNutritionLogs();
  const fitrah = useFitrahLogs();
  const nights = useNightsLogged();
  const intensities = useIntensities();
  const activities = useGrowthList('fitness-activities');
  const foods = useGrowthList('nutrition-foods');
  const practices = useGrowthList('fitrah-practices');

  const sleepM = { create: useOfflineMutation(sleepMutations.create), update: useOfflineMutation(sleepMutations.update), clear: useOfflineMutation(sleepMutations.clear) };
  const moveM = { create: useOfflineMutation(moveMutations.create), update: useOfflineMutation(moveMutations.update), clear: useOfflineMutation(moveMutations.clear) };
  const foodM = { create: useOfflineMutation(foodMutations.create), update: useOfflineMutation(foodMutations.update), clear: useOfflineMutation(foodMutations.clear) };
  const fitrahM = { create: useOfflineMutation(fitrahMutations.create), update: useOfflineMutation(fitrahMutations.update), clear: useOfflineMutation(fitrahMutations.clear) };

  const t = today();
  const [sleepState, setSleepDraft] = useState<SleepDraft>(() => newSleepDraft(undefined));
  const [moveState, setMoveDraft] = useState<MoveDraft>(() => ({ id: null, prevDate: null, activityId: null, activityName: '', intensity: 'MEDIUM', quantity: 30, unit: 'minutes', date: t, notes: '' }));
  const [foodState, setFoodDraft] = useState<FoodDraft>(() => ({ id: null, prevDate: null, foodId: null, foodName: '', quantity: '', date: t, notes: '' }));
  const [fitrahState, setFitrahDraft] = useState<FitrahDraft>(() => ({ id: null, prevDate: null, practices: [], date: t, notes: '' }));
  // An item just added with + (or a log made offline) holds its local id until it syncs: the
  // forms show and send the server's id from then on, and a practice is never listed twice
  const resolve = useServerIds();
  const sleepDraft = useMemo(() => ({ ...sleepState, id: resolveId(resolve, sleepState.id) }), [sleepState, resolve]);
  const moveDraft = useMemo(
    () => ({ ...moveState, id: resolveId(resolve, moveState.id), activityId: resolveId(resolve, moveState.activityId) }),
    [moveState, resolve]
  );
  const foodDraft = useMemo(() => ({ ...foodState, id: resolveId(resolve, foodState.id), foodId: resolveId(resolve, foodState.foodId) }), [foodState, resolve]);
  const fitrahDraft = useMemo(
    () => ({ ...fitrahState, id: resolveId(resolve, fitrahState.id), practices: resolveItems(resolve, fitrahState.practices) }),
    [fitrahState, resolve]
  );
  // The sheet the day picker goes back to
  const [dayFor, setDayFor] = useState<LogSheet>('move');

  const groups = useMemo(
    () => healthGroups({ sleep: sleep.data, fitness: fitness.data, nutrition: nutrition.data, fitrah: fitrah.data }),
    [sleep.data, fitness.data, nutrition.data, fitrah.data]
  );
  const { shown, months, next, showNext } = useMonthPaging(groups, (g) => g.day);
  const moved = useMemo(() => minutesMovedThisMonth(fitness.data ?? []), [fitness.data]);
  const nightError = sleepError(sleepDraft.bed, sleepDraft.wake, sleep.data, sleepDraft.id);

  const lists = [sleep, fitness, nutrition, fitrah];
  const { pending, error: loadError } = sectionLoad(lists);
  const showSkeleton = useDelayed(pending);

  const editingMove = moveDraft.id ? fitness.data?.find((l) => l.id === moveDraft.id) : undefined;
  const editingFood = foodDraft.id ? nutrition.data?.find((l) => l.id === foodDraft.id) : undefined;
  // The chosen chip stays on show when its list doesn't hold it: an item archived since
  // (a log being edited) or one just added while the list isn't on the device (offline)
  const activityChips = pickerItems(activities.data, moveDraft.activityId ? { id: moveDraft.activityId, name: moveDraft.activityName } : null);
  const foodChips = pickerItems(foods.data, foodDraft.foodId ? { id: foodDraft.foodId, name: foodDraft.foodName } : null);
  const practiceChips = useMemo(() => {
    const shownList = pickerItems(practices.data);
    // Practices archived since stay on the log being edited
    const extra = fitrahDraft.practices.filter((p) => !shownList.some((s) => s.id === p.id)).map((p) => ({ ...p, isDefault: false }));
    return [...shownList, ...extra];
  }, [practices.data, fitrahDraft.practices]);

  function open(tile: Tile, now: Day = today()) {
    switch (tile) {
      case 'sleep':
        setSleepDraft(newSleepDraft(sleep.data, undefined, now));
        break;
      case 'move': {
        const last = fitness.data?.[0];
        const chips = pickerItems(activities.data);
        const a = (last && chips.find((c) => c.id === last.fitnessActivityId)) ?? chips[0];
        setMoveDraft({
          id: null,
          prevDate: null,
          activityId: a?.id ?? null,
          activityName: a?.name ?? '',
          intensity: intensityName(intensities.data, last?.fitnessIntensityId ?? null) ?? 'MEDIUM',
          quantity: last?.quantity ?? 30,
          unit: last?.quantityUnit ?? 'minutes',
          date: now,
          notes: '',
        });
        break;
      }
      case 'food': {
        const f = pickerItems(foods.data)[0];
        setFoodDraft({ id: null, prevDate: null, foodId: f?.id ?? null, foodName: f?.name ?? '', quantity: '', date: now, notes: '' });
        break;
      }
      case 'fitrah':
        setFitrahDraft({ id: null, prevDate: null, practices: [], date: now, notes: '' });
        break;
    }
    flow.show(tile);
  }

  // Opened from Today's tile: once what that form offers is known, or known not to come (offline),
  // so it opens filled in as it does from here
  const known = (q: { data?: unknown; isError: boolean; fetchStatus: string }) => q.data !== undefined || q.isError || q.fetchStatus === 'paused';
  const needs = { sleep: [], move: [activities, intensities], food: [foods], fitrah: [practices] } as const;
  const settled = isTile(startLogging) && !pending && needs[startLogging].every(known);
  useEffect(() => {
    if (!settled) return;
    // Something they opened themselves meanwhile stays: one sheet can't open over another
    if (flow.open === null && !flow.swapping) open(startLogging, startDay);
    onStarted?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLogging, settled]);

  function openRow(r: HealthRow) {
    switch (r.kind) {
      case 'sleep':
        setSleepDraft(sleepDraftOf(r.log));
        return flow.show('sleep');
      case 'move':
        setMoveDraft(moveDraftOf(r.log));
        return flow.show('move');
      case 'food':
        setFoodDraft(foodDraftOf(r.log));
        return flow.show('food');
      case 'fitrah':
        setFitrahDraft(fitrahDraftOf(r.log));
        return flow.show('fitrah');
    }
  }

  /**
   * The intensity row for a name. The reference list is read once; until it is
   * (offline on a cold start) a logged row carries the same ids. A log being
   * edited keeps its own when neither knows the name, so Save never clears the
   * intensity it was saved with (a create then goes without one).
   */
  const intensityFor = (name: MoveDraft['intensity'], own: ReferenceRow | null | undefined): ReferenceRow | null =>
    intensities.data?.find((r) => r.name === name) ??
    fitness.data?.find((l) => l.fitnessIntensity?.name === name)?.fitnessIntensity ??
    own ??
    null;

  const moveVarsOf = (d: MoveDraft): MoveVars => ({
    fitnessActivityId: d.activityId!,
    activityName: d.activityName,
    intensity: intensityFor(d.intensity, d.id ? fitness.data?.find((l) => l.id === d.id)?.fitnessIntensity : null),
    quantity: d.quantity,
    quantityUnit: d.unit,
    date: d.date,
    notes: d.notes.trim() || null,
  });

  /**
   * Save from any of the four sheets: create with a toast and Undo, or save
   * changes with Undo back to what it was.
   */
  function saveWith<V extends { date: Day }>(
    m: LogHooks<V>,
    draft: { id: string | null; prevDate: Day | null },
    vars: V,
    before: V | undefined,
    words: Pick<ConfirmToast, 'message' | 'offline'>
  ) {
    flow.close();
    if (draft.id) {
      const id = draft.id;
      m.update.mutate(
        { ...vars, id, prevDate: draft.prevDate ?? vars.date },
        before
          ? { toast: { message: 'Changes saved', keepUndo: true, action: 'Undo', onAction: () => m.update.mutate({ ...before, id, prevDate: vars.date }, { toast: null }) } }
          : { toast: null }
      );
      return;
    }
    const { clientId } = m.create.mutate(vars, {
      toast: { ...words, action: 'Undo', onAction: () => m.clear.mutate({ id: clientId, date: vars.date }, { toast: null }) },
    });
  }

  function clearWith<V extends { date: Day }>(m: LogHooks<V>, id: string | null, before: V | undefined) {
    flow.close();
    if (!id || !before) return;
    m.clear.mutate(
      { id, date: before.date },
      { toast: { message: 'Log cleared', action: 'Undo', onAction: () => m.create.mutate(before, { toast: null }) } }
    );
  }

  const beforeSleep = () => {
    const l = sleep.data?.find((x) => x.id === sleepDraft.id);
    return l ? sleepVarsOf(sleepDraftOf(l)) : undefined;
  };
  const beforeMove = () => (editingMove ? moveVarsOf(moveDraftOf(editingMove)) : undefined);
  const beforeFood = () => (editingFood ? foodVarsOf(foodDraftOf(editingFood)) : undefined);
  const beforeFitrah = () => {
    const l = fitrah.data?.find((x) => x.id === fitrahDraft.id);
    return l ? fitrahVarsOf(fitrahDraftOf(l)) : undefined;
  };

  const chooseDay = (sheet: LogSheet) => {
    setDayFor(sheet);
    flow.swap('day');
  };
  const dayValue = dayFor === 'move' ? moveDraft.date : dayFor === 'food' ? foodDraft.date : fitrahDraft.date;
  const wakeDays = [shiftDay(t, -1), t];

  const sheets = (
    <>
      <SleepSheet
        visible={flow.is('sleep')}
        draft={sleepDraft}
        onDraft={setSleepDraft}
        error={nightError}
        onChooseBed={() => flow.swap('bed')}
        onChooseWake={() => flow.swap('wake')}
        onSave={() => saveWith(sleepM, sleepDraft, sleepVarsOf(sleepDraft), beforeSleep(), { message: sleepLoggedToast(sleepDraft.bed, sleepDraft.wake), offline: 'Sleep logged' })}
        onClear={() => clearWith(sleepM, sleepDraft.id, beforeSleep())}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <SleepTimeSheet
        visible={flow.is('bed')}
        title="Went to bed"
        value={sleepDraft.bed}
        days={[shiftDay(sleepDraft.wake.day, -1), sleepDraft.wake.day]}
        onChoose={(bed) => {
          setSleepDraft((d) => ({ ...d, bed }));
          flow.swap('sleep');
        }}
        onClose={() => flow.swap('sleep')}
        onClosed={flow.onClosed}
      />
      <SleepTimeSheet
        visible={flow.is('wake')}
        title="Woke up"
        value={sleepDraft.wake}
        days={wakeDays}
        onOtherDay={() => flow.swap('wakeDay')}
        onChoose={(wake) => {
          setSleepDraft((d) => withWake(d, wake));
          flow.swap('sleep');
        }}
        onClose={() => flow.swap('sleep')}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('wakeDay')}
        value={sleepDraft.wake.day}
        onChoose={(day) => {
          setSleepDraft((d) => withWake(d, { day, time: d.wake.time }));
          flow.swap('wake');
        }}
        onClose={() => flow.swap('wake')}
        onClosed={flow.onClosed}
      />
      <MoveSheet
        visible={flow.is('move')}
        draft={moveDraft}
        onDraft={setMoveDraft}
        activities={activityChips}
        onAdd={() => flow.swap('addActivity')}
        onChooseUnit={() => flow.swap('unit')}
        onChooseDay={() => chooseDay('move')}
        onSave={() => saveWith(moveM, moveDraft, moveVarsOf(moveDraft), beforeMove(), { message: `${moveDraft.activityName} logged`, offline: 'Movement logged' })}
        onClear={() => clearWith(moveM, moveDraft.id, beforeMove())}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <ChoiceSheet
        visible={flow.is('unit')}
        title="Counted in"
        options={FITNESS_UNITS.map((u) => ({ value: u, label: UNIT_LABELS[u] }))}
        value={moveDraft.unit}
        onChoose={(unit) => {
          setMoveDraft((d) => ({ ...d, unit }));
          flow.swap('move');
        }}
        onClose={() => flow.swap('move')}
        onClosed={flow.onClosed}
      />
      <FoodSheet
        visible={flow.is('food')}
        draft={foodDraft}
        onDraft={setFoodDraft}
        foods={foodChips}
        onAdd={() => flow.swap('addFood')}
        onChooseDay={() => chooseDay('food')}
        onSave={() => saveWith(foodM, foodDraft, foodVarsOf(foodDraft), beforeFood(), { message: `${foodDraft.foodName} logged`, offline: 'Food logged' })}
        onClear={() => clearWith(foodM, foodDraft.id, beforeFood())}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <FitrahSheet
        visible={flow.is('fitrah')}
        draft={fitrahDraft}
        onDraft={setFitrahDraft}
        practices={practiceChips}
        onAdd={() => flow.swap('addPractice')}
        onChooseDay={() => chooseDay('fitrah')}
        onSave={() => saveWith(fitrahM, fitrahDraft, fitrahVarsOf(fitrahDraft), beforeFitrah(), { message: 'Fitrah logged' })}
        onClear={() => clearWith(fitrahM, fitrahDraft.id, beforeFitrah())}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('day')}
        value={dayValue}
        onChoose={(date) => {
          if (dayFor === 'move') setMoveDraft((d) => ({ ...d, date }));
          else if (dayFor === 'food') setFoodDraft((d) => ({ ...d, date }));
          else setFitrahDraft((d) => ({ ...d, date }));
          flow.swap(dayFor);
        }}
        onClose={() => flow.swap(dayFor)}
        onClosed={flow.onClosed}
      />
      <AddItemSheet
        visible={flow.is('addActivity')}
        list="fitness-activities"
        existing={activities.data}
        onAdded={(a) => {
          setMoveDraft((d) => ({ ...d, activityId: a.id, activityName: a.name }));
          flow.swap('move');
        }}
        onClose={() => flow.swap('move')}
        onClosed={flow.onClosed}
      />
      <AddItemSheet
        visible={flow.is('addFood')}
        list="nutrition-foods"
        existing={foods.data}
        onAdded={(f) => {
          setFoodDraft((d) => ({ ...d, foodId: f.id, foodName: f.name }));
          flow.swap('food');
        }}
        onClose={() => flow.swap('food')}
        onClosed={flow.onClosed}
      />
      <AddItemSheet
        visible={flow.is('addPractice')}
        list="fitrah-practices"
        existing={practices.data}
        onAdded={(p) => {
          setFitrahDraft((d) => (d.practices.some((x) => resolve(x.id) === resolve(p.id)) ? d : { ...d, practices: [...d.practices, { id: p.id, name: p.name }] }));
          flow.swap('fitrah');
        }}
        onClose={() => flow.swap('fitrah')}
        onClosed={flow.onClosed}
      />
    </>
  );

  const tiles = <QuickLog label="Log for your health" items={[...HEALTH_TILES]} onSelect={(id) => isTile(id) && open(id)} />;

  if (loadError) {
    // Offline on a cold start (or a failed load): the four tiles still log (flows/09, HL-Offline).
    // Sleep needs no list; the others offer their + chips when their lists aren't on the device.
    return (
      <>
        <LoadError what="health" error={loadError} onRetry={() => retryLoad(lists)} />
        {tiles}
        {own}
        {sheets}
      </>
    );
  }
  if (pending) return showSkeleton ? <SectionSkeleton stats rows={4} /> : null;

  if (groups.length === 0) {
    return (
      <>
        <EmptyState icon="health" title="Nothing logged yet">
          Your body has a right over you. Log sleep, movement, food and the fitrah practices whenever it helps, and leave the rest.
        </EmptyState>
        {tiles}
        {own}
        {sheets}
      </>
    );
  }

  return (
    <>
      <View style={styles.stats}>
        <StatCard value={formatTotal(moved)} label={`Moved in ${monthName(monthOf(t))}`} style={styles.flex} />
        <StatCard value={String(Math.max(nights.data ?? 0, sleep.data?.length ?? 0))} label="Nights logged" style={styles.flex} />
      </View>
      {tiles}
      {own}
      <DiaryList groups={shown} row={(r) => ({ key: `${r.kind}-${r.id}`, ...rowText(r), onPress: () => openRow(r) })} />
      <MonthHistory months={months} next={next} onShowNext={showNext} />
      {sheets}
    </>
  );
}

/** A new wake-up time; the bed time keeps its place before it (same evening or same day). */
function withWake(d: SleepDraft, wake: LocalTime): SleepDraft {
  const offset = d.bed.day === d.wake.day ? 0 : -1;
  return { ...d, wake, bed: { ...d.bed, day: shiftDay(wake.day, offset) } };
}

const useStyles = makeStyles((t) => ({
  stats: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1 },
}));
