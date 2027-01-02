import type { RoutineSpot } from '@/api/routine';
import { PRAYER_NAMES } from './logic';
import { isPrayer, spotsIn, type Sequence } from './order';

/** In a sentence: "after Asr", "before Fajr". */
export const spotIn = (spot: RoutineSpot): string => (spot === 'START' ? 'before Fajr' : `after ${PRAYER_NAMES[spot]}`);
const spotWords = (spot: RoutineSpot): string => spotIn(spot).replace(/^./, (first) => first.toUpperCase());

/** Where a habit stands in the day: "After Asr", or "After Asr, 2 of 3" when others stand there too. */
export function placeWords(sequence: Sequence, id: string): string {
  const spots = spotsIn(sequence);
  const spot = spots.get(id);
  if (!spot) return '';
  const there = sequence.filter((k) => !isPrayer(k) && spots.get(k) === spot);
  return there.length > 1 ? `${spotWords(spot)}, ${there.indexOf(id) + 1} of ${there.length}` : spotWords(spot);
}
