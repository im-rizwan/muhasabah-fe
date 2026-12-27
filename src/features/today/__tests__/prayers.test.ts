import type { DailyPrayerLog } from '@/api/tracking-prayers';
import { toMinutes } from '@/features/prayer-times/time';
import { buildArc, buildDay, logsBySlot, nextOpen, nightBegun, rowWords, slotOf, statusOfLog, STATUS_TO_API } from '../prayers';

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
      ['Fajr', '5:38\u00a0AM', 'prayed'],
      ['Dhuhr', '12:33\u00a0PM', 'open'],
      ['Asr', '3:42\u00a0PM', 'upcoming'],
      ['Maghrib', '6:04\u00a0PM', 'upcoming'],
      ['Isha', '7:32\u00a0PM', 'upcoming'],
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
  const day = (now: Date | null, logs: DailyPrayerLog[] = [], of = times) => buildDay({ day: '2026-12-14', times: of, logs, friday: null, now });
  const sunrise = '06:55';
  const arcAt = (now: Date, logs: DailyPrayerLog[] = [], more: Partial<Parameters<typeof buildArc>[0]> = {}) => buildArc({ prayers: day(now, logs), now, tomorrowFajr: '05:40', sunrise, ...more })!;
  const line = (arc: ReturnType<typeof arcAt>) => [arc.title, arc.note, arc.then].filter(Boolean).join(' | ');

  // Rizwan's first evening: Isha open, and the arc said "Fajr at 5:12"
  it('leads with the prayer whose time it is, with the next one under it, all day long', () => {
    expect(line(arcAt(at(5, 38)))).toBe('Fajr now | Not logged yet | Dhuhr at 12:33\u00a0PM');
    expect(line(arcAt(at(12, 33)))).toBe('Dhuhr now | Not logged yet | Asr at 3:42\u00a0PM');
    expect(line(arcAt(at(17, 0)))).toBe('Asr now | Not logged yet | Maghrib at 6:04\u00a0PM');
    expect(line(arcAt(at(18, 4)))).toBe('Maghrib now | Not logged yet | Isha at 7:32\u00a0PM');
    expect(line(arcAt(at(23, 22)))).toBe('Isha now | Not logged yet | Fajr tomorrow at 5:40\u00a0AM');
  });

  it('once it’s logged, whatever as, leads with the next one, and says when that is tomorrow’s', () => {
    expect(line(arcAt(at(14, 0), [log('ZUHR', 'PRAYED_ON_TIME')]))).toBe('Asr at 3:42\u00a0PM | in 1 h 42 min');
    expect(line(arcAt(at(14, 0), [log('ZUHR', 'MISSED')]))).toBe('Asr at 3:42\u00a0PM | in 1 h 42 min');
    expect(line(arcAt(at(23, 22), [log('ISHA', 'PRAYED_ON_TIME')]))).toBe('Fajr tomorrow | At 5:40\u00a0AM, in 6 h 18 min');
  });

  it('between sunrise and Dhuhr no prayer’s time runs: the next one leads, also when Fajr isn’t logged', () => {
    expect(line(arcAt(at(6, 54)))).toBe('Fajr now | Not logged yet | Dhuhr at 12:33\u00a0PM');
    expect(line(arcAt(at(6, 55)))).toBe('Dhuhr at 12:33\u00a0PM | in 5 h 38 min');
  });

  it('says the same as the list, at every minute of the day', () => {
    for (let m = toMinutes(times.fajr); m < 1440; m += 1) {
      const now = at(Math.floor(m / 60), m % 60);
      const due = rowWords(day(now), now, sunrise).findIndex((w) => w.due);
      expect(arcAt(now).title.endsWith(' now')).toBe(due >= 0);
      if (due >= 0) expect(arcAt(now).title).toBe(`${day(now)[due]!.label} now`);
    }
  });

  it('on excused days no prayer is said to be waiting', () => {
    expect(line(arcAt(at(23, 22), [], { excused: true }))).toBe('Fajr tomorrow | At 5:40\u00a0AM, in 6 h 18 min');
  });

  it('places the prayers by their real times, and the sun between them', () => {
    const arc = arcAt(at(14, 0));
    expect(arc.prayers[0]).toMatchObject({ name: 'Fajr', at: 0 });
    expect(arc.prayers[4]).toMatchObject({ name: 'Isha', at: 1 });
    expect(arc.now).toBeGreaterThan(arc.prayers[1]!.at);
    expect(arc.now).toBeLessThan(arc.prayers[2]!.at);
    expect(arcAt(at(23, 22)).now).toBe(1);
  });

  it('after midnight last night’s Isha still leads until Fajr, with the sun at the end of that day', () => {
    const now = at(0, 30);
    expect(arcAt(now, [], { yesterday: day(null) })).toMatchObject({ title: 'Isha, last night', note: 'Not logged yet', then: 'Fajr at 5:38\u00a0AM', now: 1, ariaLabel: 'Isha, last night, Not logged yet, Fajr at 5:38\u00a0AM' });
    const done = arcAt(now, [], { yesterday: day(null, [log('ISHA', 'PRAYED_ON_TIME')]) });
    expect(done).toMatchObject({ title: 'Fajr at 5:38\u00a0AM', note: 'in 5 h 8 min', now: 0 });
    expect(done.then).toBeUndefined();
    // Nothing known of yesterday, or someone who began today
    expect(arcAt(at(4, 0))).toMatchObject({ title: 'Fajr at 5:38\u00a0AM', now: 0 });
    expect(line(arcAt(at(5, 37), [], { yesterday: day(null) }))).toBe('Isha, last night | Not logged yet | Fajr at 5:38\u00a0AM');
  });

  it('far north, an Isha that begins after midnight is still to come until then, and never open on the day after', () => {
    const north = { ...times, fajr: '02:40', maghrib: '22:10', isha: '00:20' };
    const five = (now: Date) => day(now, [log('MAGHRIB', 'PRAYED_ON_TIME')], north);
    expect(line(buildArc({ prayers: five(at(23, 50)), now: at(23, 50), tomorrowFajr: '02:41', sunrise: '04:30' })!)).toBe('Isha at 12:20\u00a0AM | in 30 min');
    expect(five(at(0, 30))[4]!.status).toBe('upcoming');
    const yesterday = day(null, [], north);
    expect(line(buildArc({ prayers: five(at(0, 5)), now: at(0, 5), tomorrowFajr: '02:41', sunrise: '04:30', yesterday })!)).toBe('Isha at 12:20\u00a0AM | in 15 min');
    expect(line(buildArc({ prayers: five(at(0, 30)), now: at(0, 30), tomorrowFajr: '02:41', sunrise: '04:30', yesterday })!)).toBe('Isha, last night | Not logged yet | Fajr at 2:40\u00a0AM');
    expect([nightBegun(yesterday[4], north.fajr, at(0, 5)), nightBegun(yesterday[4], north.fajr, at(0, 20))]).toEqual([false, true]);
  });

  it('is null without times', () => {
    const d = buildDay({ day: '2026-12-14', times: null, logs: [], friday: null, now: at(9, 0) });
    expect(buildArc({ prayers: d, now: at(9, 0), tomorrowFajr: null, sunrise: null })).toBeNull();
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
