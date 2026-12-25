import { useMemo } from 'react';
import { keep } from '@/ledger/here';
import { useCalendar } from '@/features/routine/queries';
import { useAuthStore } from '@/store/auth';
import { groupsFor, type PlaceGroup } from './places';

/** The places for the person signed in, by the same rules as Settings and Plan. */
export function usePlaces(): PlaceGroup[] {
  const female = useAuthStore((s) => s.user?.sex === 'FEMALE');
  const someExcused = !!useCalendar().data?.excused.length;
  const { standing } = keep.state();
  return useMemo(() => groupsFor({ excused: female || someExcused, code: standing !== 'closed' }), [female, someExcused, standing]);
}
