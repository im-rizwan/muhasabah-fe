import { addDays } from '@/features/rhythm/dates';
import { ageOn, aheadOf, birthOf, LIFE_DAYS, LIFE_MONTHS } from '../logic';

const today = '2026-12-14';

describe('the time ahead', () => {
  it('counts sixty-three lunar years: 22,325 days, a little over 61 by the solar calendar', () => {
    expect(LIFE_DAYS).toBe(22325);
    expect(LIFE_MONTHS).toBe(756);
    expect(LIFE_DAYS / 365.2425).toBeCloseTo(61.1, 1);
  });

  it('counts the days left and the months gone by', () => {
    expect(aheadOf('1990-05-02', today)).toEqual({ kind: 'ahead', left: 22325 - 13375, lived: Math.floor((13375 / 22325) * 756) });
    // One day on, one day fewer
    const one = aheadOf('1990-05-02', '2026-12-15');
    expect(one.kind === 'ahead' && one.left).toBe(22325 - 13376);
  });

  it('never counts down for someone near sixty-three, or past it', () => {
    const born = (left: number) => addDays(addDays(today, left), -LIFE_DAYS);
    expect(aheadOf(born(1062), today).kind).toBe('ahead');
    expect(aheadOf(born(1061), today)).toEqual({ kind: 'today' });
    expect(aheadOf(born(0), today)).toEqual({ kind: 'today' });
    expect(aheadOf('1940-01-01', today)).toEqual({ kind: 'today' });
  });

  it('is not for anyone under eighteen, to the day', () => {
    expect(aheadOf('2008-12-15', today)).toEqual({ kind: 'young' });
    expect(aheadOf('2008-12-14', today).kind).toBe('ahead');
    expect(ageOn('2008-02-29', '2026-02-28')).toBe(17);
    expect(ageOn('2008-02-29', '2026-03-01')).toBe(18);
  });
});

describe('the date of birth', () => {
  const form = (day: string, month: string, year: string) => birthOf({ day, month, year }, today);
  it('is read from the three boxes', () => {
    expect(form('2', '5', '1990')).toEqual({ birth: '1990-05-02' });
    expect(form(' 29 ', '02', '1992')).toEqual({ birth: '1992-02-29' });
  });
  it.each([
    ['', '5', '1990', /Add the day/],
    ['31', '2', '1990', /Check the date/],
    ['2', '13', '1990', /Check the date/],
    ['2', '5', '90', /Check the date/],
    ['15', '12', '2026', /Check the year/],
    ['2', '5', '1890', /Check the year/],
  ])('%s %s %s asks again, in words that help', (d, m, y, words) => {
    expect(form(d, m, y)).toEqual({ error: expect.stringMatching(words) });
  });
});
