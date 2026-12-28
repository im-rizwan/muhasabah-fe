import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { PAUSE_HREF } from '@/features/navigation';
import { native, type PhoneApp, type UseDay } from '../../../../modules/pause';
import { eveningWords, isEvening } from '../evening';
import { usePauseSettings } from '../settings';

/** Today, in the evening: how long the chosen apps were open. Only for someone who asked for it. */
export function EveningLine({ now }: { now: Date }) {
  const { on, evening, apps } = usePauseSettings((s) => s.settings);
  return native && on && evening && isEvening(now) ? <Line chosen={apps} /> : null;
}

function Line({ chosen }: { chosen: Record<string, string> }) {
  const router = useRouter();
  const [line, setLine] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      let here = true;
      void Promise.all([native!.use(7), native!.apps()]).then(
        ([days, apps]) => here && setLine(eveningWords(JSON.parse(days) as UseDay[], JSON.parse(apps) as PhoneApp[], chosen)),
        () => undefined
      );
      return () => {
        here = false;
      };
    }, [chosen])
  );
  if (!line) return null;
  return (
    <ListGroup title="Your phone today">
      <ListRow icon="phone" title={line} chevron onPress={() => router.push(PAUSE_HREF)} />
    </ListGroup>
  );
}
