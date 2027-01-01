/** Random days with small ticks, logs, other units, lists, goal moves and merges. SEED, ROUNDS, DEVICES; what is known to be wrong (fourth.test.ts) is left out unless KNOWN=1. */
import type { Goal, RoutineCalendar } from '@/api/routine';
import { creditDay, spanOn } from '@/features/routine/credit';
import { addDays, eachDay } from '@/features/rhythm/dates';
import { plainText } from '@/ledger/merge';
import { settle } from '@/ledger/settle';
import { Person } from '@/ledger/__testutils__/person';
import { all, join, text } from '../__testutils__/two';
/** Random days on one device and on several: past days, goals and what was done stay right, and all end the same. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
const START = '2027-02-03'; let seed = Number(process.env.SEED) || 11; const ROUNDS = Number(process.env.ROUNDS) || 3; const KNOWN = true;
const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const pick = <T,>(xs: readonly T[]) => xs[roll(xs.length)] as T | undefined;
const list = (n: number, x = 's') => ({ unit: 'STEPS', target: n, steps: Array.from({ length: n }, (_, i) => ({ id: `${x}step-${i}`, name: `${x}${i}`, count: 1, refId: null })) });
const week = () => (roll(3) ? null : { perWeek: 1 + roll(6) });
/** A size in one of the units that kind can have. */
const sizeOf = (kind: string, name: string) => {
  if (kind === 'DHIKR') return { ...(roll(2) ? list(3) : KNOWN ? list(3, 'v') : list(2, 'v')), ...week() };
  if (kind === 'QURAN') return { ...pick([{ unit: 'PAGES', target: 1 + roll(2) }, { unit: 'VERSES', target: 1 + roll(12) }, { unit: 'VERSES', target: 1 + roll(12) }, { unit: 'MINUTES', target: 1 + roll(9) }, ...(KNOWN ? [{ unit: 'TIMES', target: 1 }] : [])])!, ...week() };
  if (name.startsWith('Water')) return { unit: 'COUNT', word: KNOWN && roll(2) ? 'bottles' : 'glasses', target: 1 + roll(9), ...week() };
  return { ...pick([{ unit: 'PAGES', target: 1 + roll(9) }, { unit: 'PAGES', target: 1 + roll(9) }, { unit: 'MINUTES', target: 1 + roll(9) }])!, ...week() };
};
const KINDS = [['RAMADAN', 'Ramadan'], ['TRAVEL', 'Travel'], ['HARD', 'A hard week'], ['OWN', 'Exams']] as const;
/** What is kept in the Quran beside a reading: it must change no number anywhere. */
const keepsIn = async (p: Person, d: string) => {
  const verse = 1 + roll(9);
  await p.send('PUT', '/quran/place', { surah: 2, verse, date: d });
  await p.send('PUT', `/quran/marks/2%3A${verse}`, { on: roll(3) > 0, date: d });
  await p.send('PUT', `/quran/notes/2%3A${verse}`, { text: roll(3) ? `n${roll(9)}` : '', date: d });
};
interface W { log: string[]; touched: Set<string>; less: boolean; n: number; done: Map<string, string>; logs: { id: string; day: string }[]; many: boolean }
async function step(p: Person, day: string, w: W) {
  const c = await p.calendar(); const items = await p.items(); const op = process.env.HOT ? pick([0, 1, 0, 1, 3, 4, 5, 6, 5, 6, 8, 10, 11, 12, 13, 14, 17, 18, 20, 21, 23])! : roll(24); w.touched = new Set(); w.less = false; let said = '';
  const v = pick(c.versions); const live = items.filter((i) => !i.archivedAt); const h = pick(live); const sum = await p.day(day);
  const stop = h && (creditDay(h, day, sum)?.amount ?? 0) > 0 ? addDays(day, 1) : day; const usual = h && h.usual ? h.usual : h?.spans[h.spans.length - 1];
  const cur = c.switches.filter((s) => s.startDate <= day && s.endDate! >= day); const touch = (d: string) => eachDay(d, addDays(d, 6)).forEach((x) => w.touched.add(x));
  const nowDone = (d: string, id: string) => `${id}|${d}`;
  switch (op) {
    case 0: case 1: case 2: if (v) { const s = roll(3) ? day : addDays(day, roll(3)); said = `on ${v.name} ${s}`; await p.turnOn(v.id, s, addDays(s, roll(7))); } break;
    case 3: case 4: if (cur.length) { const s = pick(cur)!; const e = addDays(day, roll(5) - 1); said = `ends ${e}`; await p.send('PUT', `/routine/switches/${s.id}`, { endDate: e }); } break;
    case 5: case 6: if (v && h && h.kind !== 'PRAYERS') { const b = pick([{ as: 'OUT' }, { as: 'SAME' }, { as: 'OWN', ...sizeOf(h.kind, h.name) }, { as: 'OWN', ...sizeOf(h.kind, h.name) }])!; said = `${v.name} says ${h.name} ${JSON.stringify(b).slice(0, 70)}`; await p.say(v.id, h.id, b, roll(3) ? stop : day); } break;
    case 7: if (v && roll(3) === 0) { said = `remove ${v.name}`; await p.send('DELETE', `/routine/versions/${v.id}`, { from: day }); } break;
    case 8: { const [kind, name] = pick(KINDS)!; if (c.versions.length < 5) await p.send('POST', '/routine/versions', { kind, name }); if (v && roll(3) === 0) await p.send('PUT', `/routine/versions/${v.id}`, { name: `${v.name.slice(0, 8)}${roll(9)}` }); break; }
    case 9: if (live.length < 9 && v && roll(2)) { const kind = pick(['CUSTOM', 'QURAN', 'DHIKR'])!; await p.habit({ kind, name: `Only${(w.n += 1)}`, ...sizeOf(kind, ''), onlyIn: v.id }, day); } break;
    case 10: { const e = c.excused.find((x) => x.startDate <= day && (x.endDate === null || x.endDate! >= day)); if (!e) await p.send('POST', '/routine/excused', { startDate: day }); else { const end = addDays(day, roll(3) - 1); if (end >= e.startDate) { if (end < day) w.touched.add(day); await p.send('PUT', `/routine/excused/${e.id}`, { endDate: end }); } } break; }
    case 11: case 12: case 13: case 14: case 15: { const d = addDays(day, -roll(3)); if (d < START) break; const s = await p.day(d); const i = pick(items.filter((x) => spanOn(x, d) && x.kind !== 'PRAYERS')); if (!i) break; const span = spanOn(i, d)!; const was = creditDay(i, d, s)!; const e = s.routine?.find((x) => x.itemId === i.id);
      if (w.many && w.done.has(nowDone(d, i.id))) break; touch(d);
      if (span.unit === 'STEPS') { const steps = span.steps.slice(0, 1 + roll(span.steps.length)).map((x) => x.id); said = `ticks ${i.name} ${d} ${steps.length}/${span.target}`; await p.send('PUT', `/routine/items/${i.id}/days/${d}`, { steps: [...new Set([...(e?.steps ?? []), ...steps])], raise: true }); }
      else { const own = e?.unit === span.unit ? e.amount : 0; const amount = roll(3) ? Math.max(own, span.target - was.logged) : own + 1; if (amount < 1) break; said = `ticks ${i.name} ${d} ${amount}/${span.target}`; await p.send('PUT', `/routine/items/${i.id}/days/${d}`, { amount, raise: true }); }
      w.done.set(nowDone(d, i.id), p.name); break; }
    case 16: { if (w.many) break; const d = addDays(day, -roll(3)); if (d < START) break; const s = await p.day(d); const e = pick((s.routine ?? []).filter((x) => { const i = items.find((y) => y.id === x.itemId); return i && spanOn(i, d) && (KNOWN || i.kind !== 'QURAN'); })); if (!e) break; touch(d); w.less = true; said = `unticks ${d}`; await p.send('PUT', `/routine/items/${e.itemId}/days/${d}`, { amount: 0, steps: [] }); break; }
    case 17: case 18: { const d = addDays(day, -roll(3)); if (d < START) break; touch(d); const n = 1 + roll(9); const from = roll(3) ? 1 + roll(60) : 0; said = `reads ${n} ${d}${from ? ` from ${from}` : ''}`; if (!roll(3)) await keepsIn(p, d); w.logs.push({ day: d, id: (await p.send<{ id: string }>('POST', '/tracking/quran', { date: d, surahNumber: 2, versesCount: n, ...(from ? { fromVerse: from, toVerse: from + n - 1 } : null), quranActivityTypeId: 'RECITATION' })).id }); break; }
    case 19: { const l = pick(w.logs); if (l && roll(3) === 0 && p.ledger.find('quran', l.id)) { touch(l.day); w.less = true; said = `unreads ${l.day}`; await p.send('DELETE', `/tracking/quran/${l.id}`); } break; }
    case 20: if (!w.many && h && !h.onlyIn && h.kind !== 'PRAYERS' && usual?.endDate === null) { const s = sizeOf(h.kind, h.name); said = `plan ${h.name} ${JSON.stringify(s).slice(0, 60)} from ${stop}`; await p.send('PUT', `/routine/items/${h.id}/plan`, { from: stop, ...s }); } break;
    case 21: if (h && !h.onlyIn) { const way = pick(['pause', 'resume', 'archive'])!; said = `${way} ${h.name}`; await p.send('POST', `/routine/items/${h.id}/${way}`, { from: way === 'resume' ? day : stop }); } else { const i = pick(items.filter((x) => x.archivedAt)); if (i) await p.send('POST', `/routine/items/${i.id}/unarchive`, { from: day }); } break;
    case 22: if (h && (await p.goals()).length < 11 && h.kind !== 'PRAYERS') { const real = p.ledger.habits.get(h.id)!.spans; const u = real[real.length - 1]!.unit; const reach = u !== 'STEPS' && u !== 'TIMES' && roll(3); said = `goal ${h.name}`; await p.send<Goal>('POST', '/routine/goals', { kind: reach ? 'REACH' : 'KEEP', title: 'g', itemIds: [h.id], target: reach ? 900 : 20, startDate: START, ...(roll(2) ? { endDate: addDays(day, 40) } : null) }); } break;
    case 23: { const g = pick(await p.goals()); if (!g) break; if (g.pausedDays && g.endDate && roll(3)) { said = `moves goal ${g.pausedDays}`; const endDate = addDays(g.endDate, g.pausedDays); await p.send('PUT', `/routine/goals/${g.id}`, { endDate, movedFor: g.pausedDays }); const is = (await p.goals()).find((x) => x.id === g.id)!; expect({ end: is.endDate, still: is.pausedDays }).toEqual({ end: endDate, still: undefined }); } else await p.send('PUT', `/routine/goals/${g.id}`, { title: `t${roll(99)}`, target: g.target, endDate: g.endDate }); break; }
  }
  w.log.push(`${p.name} ${day} op${op} ${said}`);
}
/** Of each habit on each past day: the size, what was done, kept, asked. As the pages and Rhythm have it. */
async function state(p: Person, day: string) {
  const out = new Map<string, string>(); const yesterday = addDays(day, -1); if (yesterday < START) return out; const items = await p.items(); const ins = await p.insights(START, day, day);
  for (const d of eachDay(START, yesterday)) { const sum = await p.day(d); for (const i of items) { const c = creditDay(i, d, sum); out.set(`${i.id}|${d}`, c ? `${i.name} ${c.span.unit} ${c.amount}/${c.target}${c.kept ? ' kept' : ''}${c.planned ? ' asked' : ''}${c.span.excused ? ' ex' : ''}` : `${i.name} out`); expect(`${i.name} ${d} ${!!ins.routine?.items.find((r) => r.id === i.id)?.keptDays.includes(d)}`).toBe(`${i.name} ${d} ${!!c?.kept}`); } }
  return out;
}
const tell = (e: unknown, w: W, r: number, from: number, last = 9) => `round ${r} seed ${from}: ${(e as Error).message.replace(/\u001b\[\d+m/g, '').slice(0, 420)}\n   ${w.log.slice(-last).join('\n   ')}`;
const start = async (name: string) => { const a = await Person.make(`${START}T06:00:00Z`, name); await a.habit({ kind: 'QURAN', name: 'Quran', unit: 'VERSES', target: 5 }, START); await a.habit({ name: 'Read', target: 3, perWeek: 3 }, START); await a.habit({ name: 'Water', unit: 'COUNT', word: 'glasses', target: 8 }, START); await a.habit({ kind: 'DHIKR', name: 'Adhkar', ...list(3) }, START); for (const i of await a.items()) for (const kind of i.name === 'Adhkar' ? ['KEEP'] : ['KEEP', 'REACH']) await a.send('POST', '/routine/goals', { kind, title: 'g', itemIds: [i.id], target: kind === 'KEEP' ? 20 : 900, startDate: START, endDate: addDays(START, 60) }); return a; };
const world = (many: boolean): W => ({ log: [], touched: new Set(), less: false, n: 0, done: new Map(), logs: [], many });
/** As it is, and the days from before they were on side by side: those are kept, and counted as they were. */
describe.each([['side by side', false], ['before', true]])('%s', (_name, before) => {
beforeAll(() => { Person.before = before; });
it('one device', async () => {
  const bad: string[] = [];
  for (let r = 0; r < ROUNDS; r++) {
    const from = seed; const w = world(false); const p = await start(`r${r}`); let day = START;
    try {
      let was = await state(p, day);
      for (let n = 0; n < 60; n++) {
        p.at = `${day}T09:00:00Z`; const goals = new Map((await p.goals()).map((g) => [g.id, g])); await step(p, day, w); const now = await state(p, day);
        for (const [k, s] of was) if (!w.touched.has(k.split('|')[1]!)) expect(`${k} ${now.get(k)}`).toBe(`${k} ${s}`);
        if (!w.less) for (const g of await p.goals()) expect(`${g.id} ${Math.min(g.value, goals.get(g.id)?.value ?? 0)}`).toBe(`${g.id} ${goals.get(g.id)?.value ?? 0}`);
        const rec = text(p); settle(p.ledger, p.ledger.days.ids()); settle(p.ledger, p.ledger.days.ids()); expect(text(p)).toBe(rec);
        day = addDays(day, roll(3) ? 0 : 1); p.at = `${day}T08:00:00Z`; was = await state(p, day);
      }
    } catch (e) { bad.push(tell(e, w, r, from)); }
  }
  if (bad.length) throw new Error(`${bad.length} of ${ROUNDS}\n${bad.slice(0, 4).join('\n\n')}`);
}, 600_000);
it('several devices', async () => {
  const bad: string[] = []; const MANY = Number(process.env.DEVICES) || 3;
  for (let r = 0; r < ROUNDS; r++) {
    const from = seed; const w = world(true); const a = await start(`a${r}`); const ps = [a]; for (let i = 1; i < MANY; i++) { const b = await Person.make(`${START}T06:1${i}:00Z`, `${'abcd'[i]}${r}`); join(b, all(a)); ps.push(b); }
    let day = START;
    try {
      for (let n = 0; n < 60; n++) {
        const p = pick(ps)!; p.at = `${day}T${String(8 + Math.floor((n % 12))).padStart(2, '0')}:${10 + roll(49)}:00Z`; await step(p, day, w);
        if (roll(6) === 0) { const [x, y] = [pick(ps)!, pick(ps)!]; if (x !== y) { w.log.push(`${x.name}<-${y.name}`); join(x, all(y)); } }
        if (n % 12 === 11) {
          for (const x of ps) x.at = `${day}T21:00:00Z`; const before = new Map<string, string>(); for (const x of ps) for (const [k, s] of await state(x, day)) if (w.done.get(k) === x.name && s.includes(' kept')) before.set(k, s);
          const order = [...ps].sort(() => roll(3) - 1); for (let k = 0; k < 4; k++) for (const x of order) for (const y of order) if (x !== y) join(x, all(y));
          w.log.push('all'); for (const x of ps.slice(1)) { expect(text(x)).toBe(text(a)); expect(await x.calendar()).toEqual(await a.calendar()); expect(await x.items()).toEqual(await a.items()); expect(await x.goals()).toEqual(await a.goals()); }
          const now = await state(a, day); for (const [k, s] of before) if (!now.get(k)?.includes(' kept')) expect(`${k} ${now.get(k)}`).toBe(`${k} ${s}`);
          const c = await a.calendar(); for (const s of c.switches) if (s.endDate! >= day) expect(c.versions.some((v) => v.id === s.versionId)).toBe(true); w.done.clear();
          const reads = new Set<string>(); for (const l of w.logs) if (a.ledger.find('quran', l.id)) reads.add(l.id); w.logs = w.logs.filter((l) => reads.has(l.id));
        }
        if (n % 12 === 11 || roll(4) === 0) day = addDays(day, 1);
      }
    } catch (e) { bad.push(tell(e, w, r, from, 26)); }
  }
  if (bad.length) throw new Error(`${bad.length} of ${ROUNDS}\n${bad.slice(0, 3).join('\n\n')}`);
}, 600_000);
});
export type { RoutineCalendar }; void plainText;
