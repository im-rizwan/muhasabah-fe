import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { PAUSE_HREF } from '@/features/navigation';
import { today } from '@/features/shared/dates';
import type { DayPrayer } from '@/features/today/prayers';
import { native, type UseDay } from '../../../../modules/pause';
import { apple, shortcut } from '../../../../modules/pause/iphone';
import { usePauseSettings } from '../settings';
import { decidedNot, minutesWords, totalOf } from '../usage';
import { NOTE } from '../words';

export const screenTimeNote = NOTE;

/** From this hour on the day is far enough along to look back at it. */
export const EVENING_FROM = 18;
export const isEvening = (now: Date): boolean => now.getHours() >= EVENING_FROM;

interface PhoneDay {
  /** Minutes, or null where the phone doesn't tell. */
  minutes: number | null;
  /** How often they decided not to open an app. */
  not: number;
}

async function phoneDay(): Promise<PhoneDay | null> {
  if (native) {
    const status = await native.status();
    if (!status.use) return null;
    const days = JSON.parse(await native.use(1)) as UseDay[];
    return { minutes: totalOf(days[days.length - 1]), not: decidedNot(status.turnedBack, today()) };
  }
  const allowed = await apple?.status();
  if (allowed?.allowed) return { minutes: null, not: decidedNot(allowed.turnedBack, today()) };
  const status = await shortcut?.shortcutStatus();
  return status?.ran ? { minutes: null, not: decidedNot(status.turnedBack, today()) } : null;
}

/** Read again each time the page comes into view; null until then, and for someone who never set this up. */
export function usePhoneDay(wanted: boolean): PhoneDay | null | undefined {
  const [day, setDay] = useState<PhoneDay | null | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      if (!wanted || (!native && !apple && !shortcut)) return;
      let here = true;
      void phoneDay().then(
        (next) => here && setDay(next),
        () => here && setDay(null)
      );
      return () => {
        here = false;
      };
    }, [wanted])
  );
  return wanted ? day : undefined;
}

const PRAYED = new Set(['prayed', 'later', 'madeUp']);

/**
 * Today, in the evening: what the day held, with the time on the phone among it. Nothing is weighed against
 * anything, nothing that wasn't done is named, and a day with nothing logged gets no line about the phone.
 */
export function LookBack({ phone, prayers, quran }: { phone: PhoneDay; prayers: readonly DayPrayer[]; quran: readonly { versesCount?: number | null }[] }) {
  const router = useRouter();
  const line = usePauseSettings((s) => s.settings.line);
  const prayed = prayers.filter((p) => PRAYED.has(p.status)).length;
  const verses = quran.reduce((n, q) => n + (q.versesCount ?? 0), 0);
  const minutes = line && phone.minutes ? minutesWords(phone.minutes) : null;
  if (!(prayed || verses) || !(minutes || phone.not)) return null;
  return (
    <ListGroup title="Looking back at today">
      {[
        prayed ? <ListRow key="prayers" icon="salah" title={prayed === 1 ? '1 prayer' : `${prayed} prayers`} /> : null,
        verses ? <ListRow key="quran" icon="quran" title={verses === 1 ? '1 verse of the Quran' : `${verses} verses of the Quran`} /> : null,
        minutes ? <ListRow key="phone" icon="phone" title={`${minutes} on your phone`} chevron onPress={() => router.push(PAUSE_HREF)} /> : null,
        phone.not ? <ListRow key="not" icon="check" title={phone.not === 1 ? 'You decided once not to open an app' : `You decided ${phone.not} times not to open an app`} /> : null,
      ]}
    </ListGroup>
  );
}
