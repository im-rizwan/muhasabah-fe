import { hijriMonthOf } from '@/features/growth/intentions/logic';
import { ramadan } from '@/features/routine/versions';
import { shiftDay, type Day } from '@/features/shared/dates';
import type { PauseSettings, Season } from './settings';

export const SEASON_NAME: Record<Season['kind'], string> = { RAMADAN: 'Ramadan', LAST_TEN: 'the last ten nights' };

/** The next one, or the one that is on. A night belongs to the day after it, so the last ten begin on the evening of the 20th; the whole of that day is in it. */
export function seasonOf(kind: Season['kind'], today: Day): Season {
  let { startDate, endDate } = ramadan(today);
  if (kind === 'RAMADAN') return { kind, from: startDate, until: endDate };
  // In their very last days they're still this year's
  if (today > endDate) ({ startDate, endDate } = hijriMonthOf(endDate));
  return { kind, from: shiftDay(startDate, 19), until: endDate };
}

export const isOver = ({ season }: Pick<PauseSettings, 'season'>, today: Day): boolean => season !== null && today > season.until;
export const isToCome = ({ season }: Pick<PauseSettings, 'season'>, today: Day): boolean => season !== null && today < season.from;
/** Whether pauses and limits hold today, for someone who switched it on. */
export const inSeason = (s: Pick<PauseSettings, 'season'>, today: Day): boolean => !isOver(s, today) && !isToCome(s, today);
