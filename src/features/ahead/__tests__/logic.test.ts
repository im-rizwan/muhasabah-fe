import { addDays } from '@/features/rhythm/dates';
import { boxes, boxSide, gridHeight, gridSize, gridWidth } from '../grid';
import { ageOn, aheadOf, birthOf, daysDrawn, LIFE_DAYS, lifeYears } from '../logic';
import { STAGES } from '../stages';
import { bodyOf, lifeWords, lineOf, titleOf, WHY, WHY_SMALL } from '../words';
import { boxesFor, boxesTo63, boxOf, startOf } from '../zoom';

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
      expect(last.from + last.days).toBeGreaterThanOrEqual(daysDrawn({ lived }));
      expect(years.filter((y) => lived >= y.from && lived < y.from + y.days)).toHaveLength(1);
      expect(years.length).toBeGreaterThanOrEqual(63);
    }
  });
});

describe('the boxes', () => {
  const count = (d: string) => d.split('M').length - 1;

  it('are whole pixels, and fit', () => {
    for (const [across, max, share] of [[9, 48, 0.14], [27, 18, 0.25], [52, 10, 0.22], [30, 18, 0.2]] as const) {
      for (const [w, r] of [[248, 2], [318, 3], [288, 2.625], [354, 1], [646, 2], [379, 2.75]] as const) {
        const s = gridSize(w, across, r, max, share);
        expect(gridWidth(s)).toBeLessThanOrEqual(w);
        expect(gridWidth(s)).toBeGreaterThan(Math.min(w, across * max) - across - max);
        expect(s.pitch * r).toBeCloseTo(Math.round(s.pitch * r));
        expect(boxSide(s)).toBeGreaterThan(s.gap);
        expect(s.pitch).toBeLessThanOrEqual(max);
      }
    }
    expect(gridHeight({ across: 27, pitch: 12, gap: 3 }, 756)).toBe(28 * 12 - 3);
    expect(gridHeight({ across: 27, pitch: 12, gap: 3 }, 0)).toBe(0);
  });

  it('are drawn once each, from the row asked for', () => {
    const size = { across: 10, pitch: 12, gap: 2 };
    expect(boxes(size, 0, 2)).toBe('M0 0h10v10h-10v-10zM12 0h10v10h-10v-10z');
    expect(boxes(size, 21, 22, 2)).toBe('M12 0h10v10h-10v-10z');
    expect(boxes(size, 0, 1, 0, 0, 0.5)).toBe('M0.5 0.5h9v9h-9v-9z');
    expect(count(boxes(size, 3, 47, 0, 2))).toBe(44);
    expect(boxes(size, 5, 5)).toBe('');
  });

  it('are 63 years, 756 months or 3,190 weeks', () => {
    expect([boxesTo63('years'), boxesTo63('months'), boxesTo63('weeks')]).toEqual([63, 756, 3190]);
    for (const zoom of ['years', 'months', 'weeks'] as const) {
      expect(boxOf(zoom, LIFE_DAYS - 1)).toBe(boxesTo63(zoom) - 1);
      expect(boxesFor(zoom, { lived: 13375 })).toBe(boxesTo63(zoom));
    }
    expect([startOf('years', 63), startOf('months', 756)]).toEqual([LIFE_DAYS, LIFE_DAYS]);
  });

  it.each(['years', 'months', 'weeks'] as const)('hold every day of a life once, in %s', (zoom) => {
    const least = { years: 354, months: 29, weeks: 7 }[zoom];
    let box = 0;
    for (let day = 0; day < LIFE_DAYS + 9000; day += 1) {
      const at = boxOf(zoom, day);
      if (at !== box) {
        expect(at).toBe(box + 1);
        expect(startOf(zoom, at)).toBe(day);
        expect(day - startOf(zoom, box)).toBeGreaterThanOrEqual(least);
        expect(day - startOf(zoom, box)).toBeLessThanOrEqual(least + (zoom === 'weeks' ? 0 : 1));
        box = at;
      }
    }
  });

  it('go on to today for someone past sixty-three', () => {
    const lived = LIFE_DAYS + 3000;
    for (const zoom of ['years', 'months', 'weeks'] as const) expect(boxesFor(zoom, { lived })).toBe(boxOf(zoom, lived) + 1);
  });
});

describe('the words', () => {
  const at = (left: number) => aheadOf(born(left), today);
  it('say "if" and never promise a number', () => {
    expect(titleOf(at(8950))).toBe('If you lived 63 years');
    expect(titleOf(at(0))).toBe('Beyond 63 lunar years');
    expect(bodyOf(at(8950))).toMatch(/illustration, not a prediction/);
    expect(WHY).toMatch(/It isn’t a promise: only Allah knows/);
    expect(WHY_SMALL).toMatch(/Bukhari 3536 · Tirmidhi 3550, graded Good/);
  });
  it('count one day as one', () => {
    expect(lineOf(at(8950))).toBe('If you lived 63 years, today is one of 8,950 days ahead');
    expect(lineOf(at(1))).toBe('Today completes 63 lunar years');
    expect(lineOf(at(0))).toBe('Today is the first day given beyond 63 lunar years');
    expect(lineOf(at(-400))).toBe('Today is one of 401 days given beyond 63 lunar years');
    expect(lifeWords(at(1))).toBe('22,324 days lived, and 1 day ahead with today the first of them, if you lived 63 lunar years.');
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
