import type { Goal, RoutineCalendar, RoutineItem } from '@/api/routine';
import type { RangeInsights } from '@/api/rhythm';
import type { DaySummary } from '@/api/tracking-summary';
import type { Day } from '@/features/shared/dates';
import { Ledger, MemoryShelf } from '@/ledger/ledger';
import { localServer, type Asked } from '@/ledger/server';
import { WORLD } from '@/ledger/world';

/** Side by side only from a day no test reaches. */
export const BEFORE = { switches: [], excused: [], beside: [{ id: '2100-01-01', at: 1, changed: 1, from: '2100-01-01' }] };
/** One person's phone, asked as the screens ask. `at` is the real moment (UTC). */
export class Person {
  private asked = 0;
  /**
   * True: these are days before the routines were on side by side, when the one turned on last took the main one's place
   * (ledger/calendar.ts). Those days stay as they were counted, so their rules are still tested.
   */
  static before = false;
  private constructor(readonly ledger: Ledger, public at: string, readonly name: string) {}
  static async make(at: string, name = 'a') {
    const ledger = await Ledger.open(new MemoryShelf());
    if (Person.before) ledger.calendar.set('me', BEFORE);
    return new Person(ledger, at, name);
  }
  async send<T>(method: Asked['method'], path: string, body?: unknown, query?: Record<string, unknown>): Promise<T> {
    const now = Date.parse(this.at) + (this.asked += 1);
    jest.setSystemTime(now);
    const { status, body: answer } = await localServer({ ledger: this.ledger, userId: 'u', account: () => ({}), world: WORLD, now: () => now })({ method, path, body, query, key: method === 'POST' ? `${this.name}-${this.asked}` : undefined });
    if (status >= 400) throw new Error(`${method} ${path}: ${JSON.stringify(answer)}`);
    return (answer as { data: T } | null)?.data as T;
  }
  habit = async (body: object, startDate: Day) => (await this.send<RoutineItem>('POST', '/routine/items', { kind: 'CUSTOM', name: 'Read', unit: 'PAGES', target: 5, startDate, ...body })).id;
  tick = (id: string, date: Day, amount = 1) => this.send('PUT', `/routine/items/${id}/days/${date}`, { amount });
  items = () => this.send<RoutineItem[]>('GET', '/routine/items');
  item = async (id: string) => (await this.items()).find((i) => i.id === id)!;
  calendar = () => this.send<RoutineCalendar>('GET', '/routine/calendar');
  version = async (kind = 'RAMADAN', name = 'Ramadan') => (await this.send<RoutineCalendar>('POST', '/routine/versions', { kind, name })).versions.find((v) => v.name === name)!.id;
  say = (version: string, habit: string, body: object, from: Day) => this.send('PUT', `/routine/versions/${version}/items/${habit}`, { from, ...body });
  turnOn = (versionId: string, startDate: Day, endDate: Day) => this.send<RoutineCalendar>('POST', '/routine/switches', { versionId, startDate, endDate });
  insights = (startDate: Day, endDate: Day, today: Day) => this.send<RangeInsights>('GET', '/tracking/summary/insights', undefined, { startDate, endDate, today });
  goals = () => this.send<Goal[]>('GET', '/routine/goals');
  day = (date: Day) => this.send<DaySummary>('GET', '/tracking/summary', undefined, { date });
  pray = async (date: Day, prayerName: string) => {
    const st = (await this.send<{ id: string; name: string }[]>('GET', '/reference/prayer-statuses')).find((s) => s.name === 'PRAYED_ON_TIME')!.id;
    return this.send('POST', '/tracking/prayers/daily', { date, prayerName, prayerStatusId: st });
  };
}
