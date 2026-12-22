import type { Goal, RoutineEntry, RoutineItem, RoutineSpan } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import { creditDay, latestSpan } from '@/features/routine/credit';
import { FIVE, milestonesAt, pauseFrom, planFrom, resumeFrom } from '@/features/routine/logic';

/**
 * The routine and goals of a test copy's account (world.ts), answered with the
 * app's own counting rules, which are the server's. Never part of a real build.
 */
type Row = Record<string, any>;
const DAY_MS = 86_400_000;
const add = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00.000Z`) + n * DAY_MS).toISOString().slice(0, 10);
const ALL = [0, 1, 2, 3, 4, 5, 6];
const AREA: Record<RoutineItem['kind'], string> = { PRAYERS: 'prayer', OTHER_PRAYER: 'prayer', QURAN: 'quran', DHIKR: 'dhikr', FASTING: 'fasting', CHARITY: 'charity', STUDY: 'study', MOVEMENT: 'health', CUSTOM: 'tasks' };

type Seed = Partial<RoutineSpan> & { kind: RoutineItem['kind']; name: string; from: number; part?: RoutineItem['part']; refId?: string | null };

export class RoutineWorld {
  items: RoutineItem[] = [];
  entries: RoutineEntry[] = [];
  goals: Row[] = [];
  private next = 1;

  constructor(
    private readonly today: string,
    private readonly summary: (day: string) => DaySummary,
  ) {}

  private id(prefix: string) {
    return `${prefix}-${this.next++}`;
  }

  private seed({ kind, name, from, part = 'ANY', refId = null, ...span }: Seed): RoutineItem {
    const start = add(this.today, -from);
    const item: RoutineItem = {
      id: this.id('ri'),
      kind,
      name,
      refId,
      part,
      sortOrder: this.items.length,
      archivedAt: null,
      createdAt: `${start}T08:00:00.000Z`,
      spans: [{ startDate: start, endDate: null, unit: 'TIMES', target: 1, days: ALL, prayers: [], steps: [], ...span }],
    };
    this.items.push(item);
    return item;
  }

  private tick(item: RoutineItem, date: string, amount: number, steps: string[] = []) {
    this.entries.push({ itemId: item.id, date, amount, unit: (item.spans.find((s) => s.startDate <= date && (s.endDate ?? '9') >= date) ?? latestSpan(item)).unit, steps });
  }

  /** `days`: how far back it goes; `quiet`: nothing in the last few days. */
  fill(rnd: () => number, { long, days, quiet, istighfar }: { long: boolean; days: number; quiet: boolean; istighfar: string }) {
    const step = (id: string, name: string, count: number, refId: string | null = null) => ({ id, name, count, refId });
    const start = Math.min(days, 60);
    this.seed({ kind: 'PRAYERS', name: 'The five prayers', from: days, unit: 'PRAYERS', target: 5, prayers: [...FIVE] });
    const morning = this.seed({ kind: 'DHIKR', name: 'Morning adhkar', from: start, part: 'MORNING' });
    const quran = this.seed({ kind: 'QURAN', name: long ? 'Quran, reading slowly with the translation after Fajr and before bed' : 'Quran', from: days, unit: 'PAGES', target: 1 });
    quran.spans = planFrom(quran.spans, add(this.today, -Math.min(days, 21)), { ...latestSpan(quran), target: 2 });
    const forgive = this.seed({ kind: 'DHIKR', name: 'Istighfar', from: Math.min(days, 40), unit: 'COUNT', target: 300, refId: istighfar });
    const learn = this.seed({ kind: 'STUDY', name: 'Learn', from: Math.min(days, 35), unit: 'MINUTES', target: 15, days: [1, 2, 3, 4] });
    const evening = this.seed({ kind: 'DHIKR', name: long ? 'Everything I say before I sleep, in the order my grandmother taught me' : 'Before I sleep', from: Math.min(days, 30), part: 'EVENING', unit: 'STEPS', target: 4, steps: [step('a', 'Ayat al-Kursi', 1), step('b', 'Subhanallah', 33), step('c', 'Alhamdulillah', 33), step('d', 'Allahu Akbar', 34)] });
    this.seed({ kind: 'FASTING', name: 'Fast', from: Math.min(days, 50), days: [1, 4] });
    const water = this.seed({ kind: 'CUSTOM', name: 'No phone before Fajr', from: Math.min(days, 25), part: 'MORNING' });
    const old = this.seed({ kind: 'MOVEMENT', name: 'Walk', from: start, unit: 'MINUTES', target: 20 });
    old.spans = pauseFrom(old.spans, add(this.today, -12));
    if (long) {
      for (const name of ['Call one relative I have not spoken to this month, starting with the eldest', 'Two pages of the book by my bed', 'Put something in the masjid box', 'Tidy for ten minutes'])
        this.seed({ kind: 'CUSTOM', name, from: Math.min(days, 20) });
    }

    for (let back = days; back >= (quiet ? 5 : 1); back--) {
      const day = add(this.today, -back);
      const on = (item: RoutineItem) => creditDay(item, day, undefined)?.planned === true;
      if (on(morning) && rnd() < 0.8) this.tick(morning, day, 1);
      if (on(quran) && rnd() < 0.82) this.tick(quran, day, rnd() < 0.8 ? creditDay(quran, day, undefined)!.target : 1);
      if (on(forgive) && rnd() < 0.6) this.tick(forgive, day, rnd() < 0.5 ? 300 : 120);
      if (on(learn) && rnd() < 0.7) this.tick(learn, day, rnd() < 0.7 ? 15 : 5);
      if (on(evening) && rnd() < 0.75) this.tick(evening, day, 0, rnd() < 0.8 ? ['a', 'b', 'c', 'd'] : ['a', 'b']);
      if (on(water) && rnd() < 0.45) this.tick(water, day, 1);
      if (on(old) && rnd() < 0.5) this.tick(old, day, 20);
    }
    if (!quiet) {
      this.tick(morning, this.today, 1);
      this.tick(quran, this.today, 1);
    }
    // (nothing from before a new account began)
    const goal = (g: Row) => g.startDate >= add(this.today, -days) && this.goals.push({ id: this.id('go'), itemId: null, unit: null, endDate: null, endedOn: null, steps: [], createdAt: `${this.today}T07:00:00.000Z`, ...g });
    goal({ kind: 'KEEP', title: long ? 'Quran on most days of the month, even if it is only half a page on the hard ones' : 'Quran for a month', itemId: quran.id, target: 24, startDate: add(this.today, -18), endDate: add(this.today, 11) });
    goal({ kind: 'REACH', title: '100 pages: Quran', itemId: quran.id, unit: 'PAGES', target: 100, startDate: add(this.today, -40) });
    goal({
      kind: 'STEPS', title: 'Memorise Surah Al-Mulk', target: 5, startDate: add(this.today, -30),
      steps: ['The first ten verses', 'Up to verse 20', 'To the end', 'Without looking', 'In a prayer'].map((title, i) => ({ id: `s${i}`, title, doneOn: i < 2 ? add(this.today, -20 + i * 9) : null })),
    });
    goal({ kind: 'KEEP', title: 'Morning adhkar for two weeks', itemId: morning.id, target: 11, startDate: add(this.today, -44), endDate: add(this.today, -31) });
  }

  on(day: string): RoutineEntry[] {
    return this.entries.filter((e) => e.date === day);
  }

  private view(g: Row): Goal {
    const item = this.items.find((i) => i.id === g.itemId);
    if (g.kind === 'STEPS' || !item) {
      const done = g.steps.map((s: Row) => s.doneOn) as (string | null)[];
      return { ...g, target: g.steps.length || g.target, value: done.filter(Boolean).length, reachedOn: done.length && done.every(Boolean) ? [...done].sort().pop() : null, milestones: g.steps.map((s: Row, i: number) => ({ at: i + 1, title: s.title, reachedOn: s.doneOn })) } as Goal;
    }
    let total = 0;
    const marks = milestonesAt(g.target).map((at) => ({ at, title: null, reachedOn: null as string | null }));
    const last = [this.today, g.endDate, g.endedOn].filter(Boolean).sort()[0] as string;
    for (let day = g.startDate as string; day <= last; day = add(day, 1)) {
      const c = creditDay(item, day, this.summary(day));
      if (!c) continue;
      total += g.kind === 'KEEP' ? Number(c.kept) : c.span.unit === g.unit ? c.amount : 0;
      for (const m of marks) if (m.reachedOn === null && total >= m.at) m.reachedOn = day;
    }
    return { ...g, value: total, reachedOn: marks[marks.length - 1]!.reachedOn, milestones: marks } as Goal;
  }

  /** Lays the routine over a range's insights, as the server does. */
  insights(range: Row): Row {
    const days = new Map<string, Row>(range.days.map((d: Row) => [d.date, { ...d, areas: [...d.areas], routinePlanned: 0, routineKept: 0 }]));
    const dayOf = (date: string) => {
      const row = days.get(date) ?? { date, areas: [], prayers: 0, quranVerses: 0, tasksDone: 0, routinePlanned: 0, routineKept: 0 };
      days.set(date, row);
      return row;
    };
    const summaries = new Map<string, DaySummary>();
    const items = this.items.flatMap((item) => {
      const row: Row = { id: item.id, name: item.name, kind: item.kind, unit: latestSpan(item).unit, planned: 0, kept: 0, amount: 0, keptDays: [], partDays: [] };
      for (let day = range.startDate as string; day <= range.endDate && day <= this.today; day = add(day, 1)) {
        if (day < item.spans[0]!.startDate) continue;
        if (!summaries.has(day)) summaries.set(day, this.summary(day));
        const c = creditDay(item, day, summaries.get(day));
        if (!c) continue;
        if (c.amount > c.logged) dayOf(day).areas = [...new Set([...dayOf(day).areas, AREA[item.kind]])];
        if (c.span.unit === row.unit) row.amount += c.amount;
        if (c.kept) row.keptDays.push(day);
        else if (c.amount) row.partDays.push(day);
        if (c.planned && (c.kept || day < this.today)) {
          row.planned += 1;
          dayOf(day).routinePlanned += 1;
          if (c.kept) {
            row.kept += 1;
            dayOf(day).routineKept += 1;
          }
        }
      }
      return row.planned || row.keptDays.length || row.partDays.length ? [row] : [];
    });
    return {
      ...range,
      days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
      routine: { planned: items.reduce((n, i) => n + i.planned, 0), kept: items.reduce((n, i) => n + i.kept, 0), items },
    };
  }

  /** The answer's `data`; undefined when it isn't one of the routine's. */
  answer(method: string, parts: string[], body: Row): unknown {
    const [, what, id, act, sub] = parts;
    if (what === 'items') {
      if (method === 'GET') return this.items;
      const plan = (b: Row) => ({ unit: b.unit, target: b.unit === 'STEPS' ? b.steps.length : b.unit === 'PRAYERS' ? b.prayers.length : b.target, days: b.days ?? ALL, prayers: b.prayers ?? [], steps: b.steps ?? [] });
      if (method === 'POST' && !id) {
        const item: RoutineItem = {
          id: this.id('ri'), kind: body.kind, name: body.name, refId: body.refId ?? null, part: body.part ?? 'ANY', sortOrder: this.items.length, archivedAt: null, createdAt: `${this.today}T08:00:00.000Z`,
          spans: [{ startDate: body.startDate, endDate: null, ...plan(body) }],
        };
        this.items.push(item);
        return item;
      }
      const item = this.items.find((i) => i.id === id);
      if (!item) return undefined;
      if (method === 'DELETE') {
        this.items = this.items.filter((i) => i !== item);
        return null;
      }
      if (act === 'days') {
        const was = body.raise ? this.entries.find((e) => e.itemId === id && e.date === sub) : undefined;
        this.entries = this.entries.filter((e) => !(e.itemId === id && e.date === sub));
        const entry: RoutineEntry = { itemId: id!, date: sub!, amount: Math.max(body.amount ?? 0, was?.amount ?? 0), unit: latestSpan(item).unit, steps: [...new Set([...(was?.steps ?? []), ...(body.steps ?? [])])] };
        if (entry.amount || entry.steps.length) this.entries.push(entry);
        return entry;
      }
      if (act === 'plan') item.spans = planFrom(item.spans, body.from, plan(body));
      else if (act === 'pause' || act === 'archive') item.spans = pauseFrom(item.spans, body.from);
      else if (act === 'resume' || act === 'unarchive') item.spans = resumeFrom(item.spans, body.from);
      else Object.assign(item, body);
      if (act === 'archive') item.archivedAt = `${this.today}T08:00:00.000Z`;
      if (act === 'unarchive') item.archivedAt = null;
      return item;
    }
    if (what === 'order') return this.items;
    if (what !== 'goals') return undefined;
    if (method === 'GET') return this.goals.map((g) => this.view(g)).sort((a, b) => b.startDate.localeCompare(a.startDate));
    if (method === 'POST') {
      const item = this.items.find((i) => i.id === body.itemId);
      const goal: Row = { id: this.id('go'), itemId: null, endDate: null, endedOn: null, steps: [], target: body.steps?.length, createdAt: `${this.today}T08:00:00.000Z`, ...body, unit: body.kind === 'REACH' && item ? latestSpan(item).unit : null };
      this.goals.push(goal);
      return this.view(goal);
    }
    const goal = this.goals.find((g) => g.id === id);
    if (!goal) return undefined;
    if (method === 'DELETE') {
      this.goals = this.goals.filter((g) => g !== goal);
      return null;
    }
    if (act === 'steps') goal.steps = goal.steps.map((s: Row) => (s.id === sub ? { ...s, doneOn: body.doneOn } : s));
    else Object.assign(goal, body);
    return this.view(goal);
  }
}
