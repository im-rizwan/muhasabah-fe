/**
 * A night across the clock change where the clocks go back (London: 02:00 BST
 * is 01:00 GMT on 25 October 2026). The row's length comes from the UTC
 * instants, so it holds in any zone; run with TZ=Europe/London to see the
 * clock change itself (jest can't switch the zone inside a test file).
 */
import type { SleepLog } from '@/api/growth';
import { healthGroups, nightMinutes, rowText, sleepSheetTitle } from '../health/logic';

describe('sleep across a clock change', () => {
  it('the row counts the hours slept, from the UTC instants', () => {
    // To bed 23:00 BST, up at 01:30 GMT: the second 01:30 of the night, 3 hr 30 min later
    const night: SleepLog = { id: 's', bedtime: '2026-10-24T22:00:00.000Z', wakeupTime: '2026-10-25T01:30:00.000Z', sleepQuality: null, date: '2026-10-25T00:00:00.000Z' };
    expect(nightMinutes(night)).toBe(210);
    const [row] = healthGroups({ sleep: [night] })[0]!.items;
    expect(rowText(row!).subtitle).toMatch(/^3 hr 30 min · /);
  });
});

describe('the sleep sheet’s title', () => {
  const now = new Date(2026, 11, 14, 9, 0);
  const wake = (day: string) => ({ day, time: '05:30' });

  it('says last night while they woke up today, and names the night once Woke up moves to an earlier day', () => {
    expect(sleepSheetTitle({ id: null, prevDate: null, bed: { day: '2026-12-11', time: '23:00' }, wake: wake('2026-12-14') }, now)).toBe('Last night’s sleep');
    expect(sleepSheetTitle({ id: null, prevDate: null, bed: { day: '2026-12-11', time: '23:00' }, wake: wake('2026-12-12') }, now)).toBe('Sleep, Friday night');
  });

  it('an edit keeps the night it was saved under', () => {
    expect(sleepSheetTitle({ id: 's', prevDate: '2026-12-14', bed: { day: '2026-12-11', time: '23:00' }, wake: wake('2026-12-12') }, now)).toBe('Sleep, Sunday night');
  });
});
