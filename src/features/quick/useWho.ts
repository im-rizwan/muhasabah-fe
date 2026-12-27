import { useMemo } from 'react';
import { keep } from '@/ledger/here';
import { useCalendar } from '@/features/routine/queries';
import { useAuthStore } from '@/store/auth';
import { groupsFor, type PlaceGroup } from './places';

/** The places for the person signed in. Excused days are found by someone who hasn't said whether they're a woman, too. */
export function usePlaces(): PlaceGroup[] {
  const maybe = useAuthStore((s) => s.user?.sex !== 'MALE');
  const someExcused = !!useCalendar().data?.excused.length;
  const { standing } = keep.state();
  return useMemo(() => groupsFor({ excused: maybe || someExcused, code: standing !== 'closed' }), [maybe, someExcused, standing]);
}
