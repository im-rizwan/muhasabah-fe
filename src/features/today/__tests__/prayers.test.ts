import type { DailyPrayerLog } from '@/api/tracking-prayers';
import { toMinutes } from '@/features/prayer-times/time';
import { buildDay, comingNext, logsBySlot, nextOpen, nightBegun, rowWords, slotOf, statusOfLog, STATUS_TO_API } from '../prayers';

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

describe('comingNext', () => {
  const day = (now: Date | null, logs: DailyPrayerLog[] = [], of = times) => buildDay({ day: '2026-12-14', times: of, logs, friday: null, now });
  const sunrise = '06:55';
  const next = (now: Date, logs: DailyPrayerLog[] = [], more: Partial<Parameters<typeof comingNext>[0]> = {}) => comingNext({ prayers: day(now, logs), now, tomorrowFajr: '05:40', sunrise, ...more });

  // Rizwan's first evening: Isha open, and Today said "Fajr at 5:12"
  it('says when the next one is, and only that, while a prayer waits to be logged', () => {
    expect(next(at(5, 38))).toBe('Dhuhr at 12:33\u00a0PM');
    expect(next(at(12, 33))).toBe('Asr at 3:42\u00a0PM');
    expect(next(at(17, 0))).toBe('Maghrib at 6:04\u00a0PM');
    expect(next(at(18, 4))).toBe('Isha at 7:32\u00a0PM');
    expect(next(at(23, 22))).toBe('Fajr tomorrow at 5:40\u00a0AM');
  });

  it('once it’s logged, whatever as, says how long it is until then; tomorrow’s is only tomorrow’s', () => {
    expect(next(at(14, 0), [log('ZUHR', 'PRAYED_ON_TIME')])).toBe('Asr at 3:42\u00a0PM, in 1 h 42 min');
    expect(next(at(14, 0), [log('ZUHR', 'MISSED')])).toBe('Asr at 3:42\u00a0PM, in 1 h 42 min');
    expect(next(at(23, 22), [log('ISHA', 'PRAYED_ON_TIME')])).toBe('Fajr tomorrow at 5:40\u00a0AM');
  });

  it('between sunrise and Dhuhr no prayer’s time runs, also when Fajr isn’t logged', () => {
    expect(next(at(6, 54))).toBe('Dhuhr at 12:33\u00a0PM');
    expect(next(at(6, 55))).toBe('Dhuhr at 12:33\u00a0PM, in 5 h 38 min');
  });

  it('agrees with the list at every minute of the day about whether a prayer waits', () => {
    for (let m = toMinutes(times.fajr); m < toMinutes(times.isha); m += 1) {
      const now = at(Math.floor(m / 60), m % 60);
      expect(next(now)!.includes(', in ')).toBe(!rowWords(day(now), now, sunrise).some((w) => w.due));
    }
  });

  it('on excused days no prayer is said to be waiting', () => {
    expect(next(at(14, 0), [], { excused: true })).toBe('Asr at 3:42\u00a0PM, in 1 h 42 min');
  });

  it('after midnight it is this morning’s Fajr, with no hours to it while last night’s Isha waits', () => {
    expect(next(at(0, 30), [], { yesterday: day(null) })).toBe('Fajr at 5:38\u00a0AM');
    expect(next(at(0, 30), [], { yesterday: day(null, [log('ISHA', 'PRAYED_ON_TIME')]) })).toBe('Fajr at 5:38\u00a0AM, in 5 h 8 min');
    // Nothing known of yesterday, or someone who began today
    expect(next(at(4, 0))).toBe('Fajr at 5:38\u00a0AM, in 1 h 38 min');
  });

  it('far north, an Isha that begins after midnight is still to come until then, and never open on the day after', () => {
    const north = { ...times, fajr: '02:40', maghrib: '22:10', isha: '00:20' };
    const five = (now: Date) => day(now, [log('MAGHRIB', 'PRAYED_ON_TIME')], north);
    const said = (now: Date, yesterday: ReturnType<typeof day> | null = null) => comingNext({ prayers: five(now), now, tomorrowFajr: '02:41', sunrise: '04:30', yesterday });
    expect(said(at(23, 50))).toBe('Isha at 12:20\u00a0AM, in 30 min');
    expect(five(at(0, 30))[4]!.status).toBe('upcoming');
    const yesterday = day(null, [], north);
    expect(said(at(0, 5), yesterday)).toBe('Isha at 12:20\u00a0AM, in 15 min');
    expect(said(at(0, 30), yesterday)).toBe('Fajr at 2:40\u00a0AM');
    expect([nightBegun(yesterday[4], north.fajr, at(0, 5)), nightBegun(yesterday[4], north.fajr, at(0, 20))]).toEqual([false, true]);
  });

  it('is null without times', () => {
    const d = buildDay({ day: '2026-12-14', times: null, logs: [], friday: null, now: at(9, 0) });
    expect(comingNext({ prayers: d, now: at(9, 0), tomorrowFajr: null, sunrise: null })).toBeNull();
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
