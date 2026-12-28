import type { RoutineItem, RoutineSpan } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import { makePlan } from '@/features/reminders/plan';
import { DEFAULTS } from '@/features/reminders/settings';
import { askedOf, weekOf } from '@/ledger/calendar';
import { eachDay } from '@/features/rhythm/dates';
jest.mock('@/services/kv-storage', () => ({ createKeyValueStorage: () => ({ getString: () => undefined, set: () => undefined, remove: () => undefined, clear: () => undefined }) }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
const span = (o: Partial<RoutineSpan>): RoutineSpan => ({ startDate: '2026-12-01', endDate: null, unit: 'TIMES', target: 1, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [], ...o });
/** Which days of this week (Mon 21 to Sun 27 Dec) the evening asks, seen from `at`; and which Today and Rhythm would say are needed, nothing more done. */
function both(spans: RoutineSpan[], at: string, done: string[]) {
  const gym = { id: 'w', kind: 'CUSTOM', name: 'Walk', refId: null, part: 'ANY', sortOrder: 0, archivedAt: null, createdAt: '2026-12-01T00:00:00.000Z', spans } as RoutineItem;
  const week = weekOf(spans, at, (d) => done.includes(d))!;
  const today = { date: at, dailyPrayers: [], otherPrayers: [], quran: [], dhikr: [], fasting: [], charity: [], study: [], skills: [], fitness: [], nutrition: [], sleep: [], fitrah: [], tasks: [], routine: done.includes(at) ? [{ itemId: 'w', amount: 1, unit: 'TIMES', steps: [], date: at }] : [], weeks: [{ itemId: 'w', ...week }] } as unknown as DaySummary;
  const [y, m, d] = at.split('-').map(Number);
  const { items } = makePlan({ now: new Date(y!, m! - 1, d!, 14), owner: 'me', place: { latitude: 28.61, longitude: 77.21, timezone: 'Asia/Kolkata' }, config: { id: 'c', calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: null, fajrAdjustment: 0, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: 0 } as never, times: null, routine: [gym], today, done: done.includes(at) ? [`${at}/habit/w`] : [], skipped: [], settings: { ...DEFAULTS, on: true, offered: true } });
  const evening = items.filter((i) => i.id.endsWith('/evening') && i.id >= at && i.id < '2026-12-28' && JSON.stringify(i).includes('Walk')).map((i) => i.id.slice(8, 10)).join(' ');
  const needed = eachDay(at, '2026-12-27').filter((x) => { const w = weekOf(spans, x, (q) => done.includes(q)); return w && !done.includes(x) && askedOf(w, false); }).map((x) => x.slice(8)).join(' ');
  return { evening, needed };
}
it.each([
  ['R0 plain', [span({ perWeek: 3 })], '2026-12-22', []],
  ['R1 five a week, once a week from Thursday in Travel', [span({ perWeek: 5, endDate: '2026-12-23' }), span({ perWeek: 1, startDate: '2026-12-24', versionId: 'v' })], '2026-12-22', []],
  ['R2 once a week in Travel and done, five again from Thursday', [span({ perWeek: 1, endDate: '2026-12-23', versionId: 'v' }), span({ perWeek: 5, startDate: '2026-12-24' })], '2026-12-22', ['2026-12-22']],
  ['R3 three a week, left out from Saturday, seen on Tuesday', [span({ perWeek: 3, endDate: '2026-12-25' })], '2026-12-22', []],
  ['R4 the same, seen on the last day it is asked', [span({ perWeek: 3, endDate: '2026-12-25' })], '2026-12-25', []],
] as [string, RoutineSpan[], string, string[]][])('%s', (_n, spans, at, done) => { const { evening, needed } = both(spans, at, done); expect(evening).toBe(needed); });
