import { useMemo } from 'react';
import { Platform } from 'react-native';
import { useAdding } from '@/features/key/adding';
import { keep } from '@/ledger/here';
import { useCanPause } from '@/features/pause/phone';
import { useCalendar } from '@/features/routine/queries';
import { useAuthStore } from '@/store/auth';
import { groupsFor, type PlaceGroup } from './places';

/** The places for the person signed in. Excused days are found by someone who hasn't said whether they're a woman, too. */
export function usePlaces(): PlaceGroup[] {
  const maybe = useAuthStore((s) => s.user?.sex !== 'MALE');
  const someExcused = !!useCalendar().data?.excused.length;
  const { standing } = keep.state();
  const key = useAdding() === 'now';
  // The website says where it is
  const pause = useCanPause() || Platform.OS === 'web';
  return useMemo(() => groupsFor({ excused: maybe || someExcused, code: standing !== 'closed', key, pause }), [maybe, someExcused, standing, key, pause]);
}
