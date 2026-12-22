import { addDays } from '@/features/rhythm/dates';
import { gaps, gridHeight, gridSize, gridWidth, stretch, type GridSize } from '../grid';
import { ageOn, aheadOf, birthOf, boxesOf, LIFE_DAYS, lifeYears } from '../logic';
import { STAGES } from '../stages';

const today = '2026-12-14';
/** Born so that this many days are left today, today included. */
const born = (left: number) => addDays(addDays(today, left), -LIFE_DAYS);

describe('the time ahead', () => {
  it('counts sixty-three lunar years: 22,325 days, a little over 61 by the solar calendar', () => {
    expect(LIFE_DAYS).toBe(22325);
    expect(LIFE_DAYS / 365.2425).toBeCloseTo(61.1, 1);
  });

  it('counts the days lived and the days left, and each midnight moves one over', () => {
    expect(aheadOf('1990-05-02', today)).toEqual({ stage: 'building', lived: 13375, left: 8950, beyond: 0 });
    expect(aheadOf('1990-05-02', '2026-12-15')).toMatchObject({ lived: 13376, left: 8949 });
  });

  it('gives the true number near sixty-three, and counts up past it, never zero or below', () => {
    expect(aheadOf(born(2835), today)).toMatchObject({ stage: 'middle', left: 2835 });
    expect(aheadOf(born(2834), today)).toMatchObject({ stage: 'near', left: 2834 });
    expect(aheadOf(born(1), today)).toMatchObject({ stage: 'near', left: 1, beyond: 0 });
    expect(aheadOf(born(0), today)).toMatchObject({ stage: 'past', left: 0, beyond: 1 });
    expect(aheadOf(born(-400), today)).toMatchObject({ stage: 'past', left: 0, beyond: 401 });
  });

  it('has words and a verse or hadith for every age', () => {
    const stageAt = (birth: string) => aheadOf(birth, today).stage;
    expect([stageAt('2013-12-14'), stageAt('2001-12-15'), stageAt('2001-12-14'), stageAt('1986-12-15'), stageAt('1986-12-14'), stageAt('1950-01-01')]).toEqual(['young', 'young', 'building', 'building', 'middle', 'past']);
    for (const s of Object.values(STAGES)) {
      expect(s.quote.reference).toMatch(/QuranEnc|HadeethEnc/);
      expect(`${s.title} ${s.words}`).not.toMatch(/wast|too late|only \d|left/i);
    }
    expect(ageOn('2008-02-29', '2026-02-28')).toBe(17);
    expect(ageOn('2008-02-29', '2026-03-01')).toBe(18);
  });

  it('lays the years end to end, with no day missing or drawn twice', () => {
    for (const lived of [0, 13375, LIFE_DAYS - 1, LIFE_DAYS, LIFE_DAYS + 5000]) {
      const years = lifeYears({ lived });
      years.forEach((y, i) => {
        expect(y.from).toBe(i ? years[i - 1]!.from + years[i - 1]!.days : 0);
        expect([354, 355]).toContain(y.days);
      });
      const last = years.at(-1)!;
      expect(last.from + last.days).toBeGreaterThanOrEqual(boxesOf({ lived }));
      expect(years.filter((y) => lived >= y.from && lived < y.from + y.days)).toHaveLength(1);
      expect(years.length).toBeGreaterThanOrEqual(63);
    }
  });
});

describe('the boxes', () => {
  /** How many boxes an outline covers. */
  const area = (d: string, { pitch }: GridSize) =>
    [...d.matchAll(/M([\d.]+) ([\d.]+)H([\d.]+)V([\d.]+)/g)].reduce((n, [, x0, y0, x1, y1]) => n + ((Number(x1) - Number(x0)) / pitch) * ((Number(y1) - Number(y0)) / pitch), 0);
  const size = gridSize(354, 118, 2, 4);

  it('are whole pixels, and fit', () => {
    expect(size).toEqual({ across: 118, pitch: 3, gap: 0.5 });
    for (const [w, r] of [[248, 2], [318, 3], [288, 2.625], [354, 1], [680, 2]] as const) {
      const s = gridSize(w, 118, r, 4);
      expect(gridWidth(s)).toBeLessThanOrEqual(w);
      expect(s.pitch * r).toBeCloseTo(Math.round(s.pitch * r));
      expect(s.gap).toBeLessThan(s.pitch);
    }
    expect(gridHeight(size, LIFE_DAYS)).toBe(190 * 3 - 0.5);
  });

  it.each([[0, 0], [0, 5], [3, 118], [3, 119], [100, 400], [0, 22325], [13375, 13376], [13376, 22325]])('cover exactly the days %i to %i', (from, to) => {
    expect(area(stretch(size, from, to), size)).toBeCloseTo(to - from);
  });

  it('are drawn as a few shapes, not thousands', () => {
    expect(gaps(size, LIFE_DAYS).split('M')).toHaveLength(118 + 190 + 1);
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
