import { AGE, daysDrawn, lunarDays, type Ahead } from './logic';

/** The same life in larger or smaller boxes. */
export type Zoom = 'years' | 'months' | 'weeks' | 'days';
export const ZOOMS: { value: Zoom; label: string }[] = [
  { value: 'years', label: 'Years' },
  { value: 'months', label: 'Months' },
  { value: 'weeks', label: 'Weeks' },
  { value: 'days', label: 'Days' },
];
/** Months: one picture on one screen, its boxes still large enough to see one by one. */
export const FIRST_ZOOM: Zoom = 'months';

/** What a box stands for: "Each box is one month". */
export const BOX_WORDS: Record<Zoom, string> = {
  years: 'Each box is one year',
  months: 'Each box is one month',
  weeks: 'Each box is one week',
  days: 'Each box is one day',
};

/** The zooms that show the whole life at once; days scroll (LifeDays). */
export type WholeZoom = Exclude<Zoom, 'days'>;

const MONTHS = 12;
const WEEK = 7;
const PER_YEAR: Record<'years' | 'months', number> = { years: 1, months: MONTHS };

/** The day of life a box starts on. Years and months are those of the Islamic calendar. */
export const startOf = (zoom: WholeZoom, box: number): number => (zoom === 'weeks' ? box * WEEK : lunarDays(box / PER_YEAR[zoom]));

/** The box a day of life is in. */
export function boxOf(zoom: WholeZoom, day: number): number {
  let box = Math.floor(day / startOf(zoom, 1));
  while (startOf(zoom, box) > day) box -= 1;
  while (startOf(zoom, box + 1) <= day) box += 1;
  return box;
}

/** Boxes to sixty-three: 63 years, 756 months, or 3,190 weeks. */
export const boxesTo63 = (zoom: WholeZoom): number => (zoom === 'weeks' ? Math.ceil(lunarDays(AGE) / WEEK) : AGE * PER_YEAR[zoom]);

/** All the boxes drawn for a life: to sixty-three, and on to today for someone past it. */
export const boxesFor = (zoom: WholeZoom, ahead: Pick<Ahead, 'lived'>): number => Math.max(boxesTo63(zoom), boxOf(zoom, daysDrawn(ahead) - 1) + 1);
