import { addDays } from '@/features/rhythm/dates';
<<<<<<< HEAD
import { fallsOn, nextDays } from '../falls';
=======
import { fallsOn, leftOut, nextDays } from '../falls';
>>>>>>> feat/own-lists
import { islamicDay } from '../islamic';

/** Which days a plan falls on, and the Islamic date behind some of them. */

it('has the same Islamic date as the platform’s own calendar, every day for fifty years', () => {
  const theirs = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' });
  const wrong: string[] = [];
  let previous = islamicDay('2024-07-06');
  for (let day = '2024-07-07'; day < '2076-01-01'; day = addDays(day, 1)) {
    const mine = islamicDay(day);
    const parts = Object.fromEntries(theirs.formatToParts(new Date(`${day}T12:00:00Z`)).map((p) => [p.type, parseInt(p.value, 10)]));
    if (mine.day !== parts.day || mine.month !== parts.month || mine.year !== parts.year) wrong.push(day);
    // A month is as long as it says
    if (mine.day === 1 && day > '2024-07-07' && previous.day !== previous.length) wrong.push(`${day} length`);
    previous = mine;
  }
  expect(wrong).toEqual([]);
});

it('goes on outside the table, one day after another', () => {
  for (const start of ['2020-01-01', '2090-01-01']) {
    let before = islamicDay(start);
    for (let i = 1; i < 800; i += 1) {
      const now = islamicDay(addDays(start, i));
      expect(now.day === before.day + 1 || (now.day === 1 && before.day >= 29)).toBe(true);
      before = now;
    }
  }
});

const ALL = [0, 1, 2, 3, 4, 5, 6];
describe('a plan', () => {
  it('falls every so many days from its first, over years and leap days, before it too', () => {
    const every = { days: ALL, every: { days: 3, from: '2027-12-30' } };
    expect(nextDays(every, '2027-12-24', 6)).toEqual(['2027-12-24', '2027-12-27', '2027-12-30', '2028-01-02', '2028-01-05', '2028-01-08']);
    expect(nextDays(every, '2028-02-27', 3)).toEqual(['2028-02-28', '2028-03-02', '2028-03-05']);
  });

  it('falls on a date the month doesn’t have on its last day, once', () => {
    const monthly = { days: ALL, month: { of: 'CALENDAR' as const, on: [30, 31] } };
    expect(nextDays(monthly, '2027-01-29', 6)).toEqual(['2027-01-30', '2027-01-31', '2027-02-28', '2027-03-30', '2027-03-31', '2027-04-30']);
  });

<<<<<<< HEAD
  it('falls on the white days, and leaves out what it was told to', () => {
    const white = { days: ALL, month: { of: 'ISLAMIC' as const, on: [13, 14, 15], not: ['12/13'] } };
    const found = nextDays(white, '2027-05-01', 6);
    expect(found.map((d) => `${islamicDay(d).month}/${islamicDay(d).day}`)).toEqual(['12/14', '12/15', '1/13', '1/14', '1/15', '2/13']);
    expect(found.every((d) => fallsOn(white, d))).toBe(true);
  });
});
=======
  it('falls on the white days, and for a fast not on those after Eid al-Adha', () => {
    const white = { days: ALL, month: { of: 'ISLAMIC' as const, on: [13, 14, 15] } };
    expect(nextDays(white, '2027-05-01', 2).map((d) => islamicDay(d).day)).toEqual([13, 14]);
    const found = nextDays(white, '2027-05-01', 5, 'FASTING');
    expect(found.map((d) => `${islamicDay(d).month}/${islamicDay(d).day}`)).toEqual(['12/15', '1/13', '1/14', '1/15', '2/13']);
    expect(found.every((d) => fallsOn(white, d))).toBe(true);
  });
});

it('leaves out both Eids and the three days after, with a day more for a later moon, for a fast and nothing else', () => {
  const out = (from: string, to: string, ramadan = false) => {
    const found: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) if (leftOut('FASTING', d, ramadan)) found.push(d);
    return found;
  };
  expect(out('2027-01-01', '2027-12-31')).toEqual(['2027-03-09', '2027-03-10', '2027-05-16', '2027-05-17', '2027-05-18', '2027-05-19', '2027-05-20']);
  // Their own Ramadan is still on: only Shawwal waits for it
  expect(out('2027-01-01', '2027-12-31', true)).toEqual(['2027-05-16', '2027-05-17', '2027-05-18', '2027-05-19', '2027-05-20']);
  expect(leftOut('CUSTOM', '2027-03-09')).toBe(false);
});
>>>>>>> feat/own-lists
