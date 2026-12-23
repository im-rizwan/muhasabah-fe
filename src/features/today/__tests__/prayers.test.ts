import type { DailyPrayerLog } from '@/api/tracking-prayers';
import { buildArc, buildDay, logsBySlot, nextOpen, slotOf, statusOfLog, STATUS_TO_API } from '../prayers';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});

const times = { fajr: '05:38', zuhr: '12:33', asr: '15:42', maghrib: '18:04', isha: '19:32' };
const at = (hh: number, mm: number) => new Date(2026, 11, 14, hh, mm);

function log(prayerName: DailyPrayerLog['prayerName'], status: string, extra: Partial<DailyPrayerLog> = {}): DailyPrayerLog {
  return { id: `id-${prayerName}`, prayerName, prayerStatusId: `s-${status}`, prayerStatus: { id: `s-${status}`, name: status as never }, date: '2026-12-14T00:00:00.000Z', ...extra };
}

describe('status words ↔ API (decided 15 Dec)', () => {
  it('maps the four words to the four API statuses', () => {
    expect(STATUS_TO_API).toEqual({ prayed: 'PRAYED_ON_TIME', later: 'PRAYED_LATE', missed: 'MISSED', madeUp: 'QADA' });
  });

  it('reads a log’s status by its joined name, then by the id list; an unknown one is never “missed”', () => {
    expect(statusOfLog(log('FAJR', 'QADA'))).toBe('madeUp');
    expect(statusOfLog({ ...log('FAJR', 'X'), prayerStatus: null, prayerStatusId: 'abc' }, { abc: 'MISSED' })).toBe('missed');
    expect(statusOfLog({ ...log('FAJR', 'X'), prayerStatus: null })).toBe('later');
  });

  it('puts Jumu’ah in the Zuhr slot', () => {
    expect(slotOf('JUMMAH')).toBe('ZUHR');
    expect(slotOf('ASR')).toBe('ASR');
  });
});

describe('buildDay', () => {
  it('TD-Today: logged, open (time has come) and upcoming', () => {
    const day = buildDay({ day: '2026-12-14', times, logs: [log('FAJR', 'PRAYED_ON_TIME')], friday: null, now: at(15, 0) });
    expect(day.map((p) => [p.label, p.time, p.status])).toEqual([
      ['Fajr', '5:38', 'prayed'],
      ['Dhuhr', '12:33', 'open'],
      ['Asr', '15:42', 'upcoming'],
      ['Maghrib', '18:04', 'upcoming'],
      ['Isha', '19:32', 'upcoming'],
    ]);
    expect(day[1]!.prayerName).toBe('ZUHR');
    expect(day[0]!.arabic).toBe('الفجر');
  });

  it('TD-Friday: the second slot is Jumu’ah and logs as JUMMAH, unless already logged as Zuhr', () => {
    const friday = buildDay({ day: '2026-12-18', times, logs: [], friday: 'JUMMAH', now: at(13, 0) });
    expect(friday[1]).toMatchObject({ label: 'Jumu’ah', prayerName: 'JUMMAH', arabic: 'الجمعة', status: 'open' });
    const asZuhr = buildDay({ day: '2026-12-18', times, logs: [log('ZUHR', 'PRAYED_LATE', { date: '2026-12-18' })], friday: 'JUMMAH', now: at(13, 0) });
    expect(asZuhr[1]).toMatchObject({ label: 'Dhuhr', prayerName: 'ZUHR', status: 'later' });
  });

  it('a past day has nothing upcoming, and works without times', () => {
    const day = buildDay({ day: '2026-12-10', times: null, logs: [], friday: null, now: null });
    expect(day.every((p) => p.status === 'open' && p.time === '')).toBe(true);
  });

  it('ignores logs from another day', () => {
    const day = buildDay({ day: '2026-12-14', times, logs: [log('FAJR', 'MISSED', { date: '2026-12-13' })], friday: null, now: at(6, 0) });
    expect(day[0]!.status).toBe('open');
  });

  it('keeps the latest log in a slot', () => {
    const bySlot = logsBySlot([log('ZUHR', 'MISSED', { id: 'a' }), log('JUMMAH', 'PRAYED_ON_TIME', { id: 'b' })]);
    expect(bySlot.ZUHR?.id).toBe('b');
  });
});

describe('buildArc', () => {
  const day = (now: Date) => buildDay({ day: '2026-12-14', times, logs: [], friday: null, now });

  it('“Next” is the next prayer whose time hasn’t come (TD-Today: Asr at 15:42)', () => {
    const now = at(14, 0);
    const arc = buildArc(day(now), now, '05:39')!;
    expect(arc.title).toBe('Asr at 15:42');
    expect(arc.prayers[0]).toMatchObject({ name: 'Fajr', at: 0 });
    expect(arc.prayers[4]).toMatchObject({ name: 'Isha', at: 1 });
    expect(arc.now).toBeGreaterThan(arc.prayers[1]!.at);
    expect(arc.now).toBeLessThan(arc.prayers[2]!.at);
  });

  it('before Fajr: Fajr, with the marker at the start', () => {
    const now = at(4, 0);
    expect(buildArc(day(now), now, '05:39')).toMatchObject({ title: 'Fajr at 5:38', now: 0 });
  });

  it('after Isha: tomorrow’s Fajr', () => {
    const now = at(21, 0);
    expect(buildArc(day(now), now, '05:40')).toMatchObject({ title: 'Fajr at 5:40', now: 1 });
  });

  it('is null without times', () => {
    const d = buildDay({ day: '2026-12-14', times: null, logs: [], friday: null, now: at(9, 0) });
    expect(buildArc(d, at(9, 0), null)).toBeNull();
  });
});

describe('nextOpen (TD-Return)', () => {
  it('offers the latest prayer whose time has come and isn’t logged', () => {
    const d = buildDay({ day: '2026-12-14', times, logs: [], friday: null, now: at(16, 0) });
    expect(nextOpen(d)?.label).toBe('Asr');
  });

  it('offers nothing before Fajr', () => {
    const d = buildDay({ day: '2026-12-14', times, logs: [], friday: null, now: at(4, 0) });
    expect(nextOpen(d)).toBeNull();
  });
});
