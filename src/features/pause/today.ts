import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { today } from '@/features/shared/dates';
import { native, type PauseStatus, type UseDay } from '../../../modules/pause';
import { apple, shortcut } from '../../../modules/pause/iphone';
import { troubleOf } from './health';
import { canPause, DAYS, useCanPause } from './phone';
import { usePauseSettings, type PauseSettings } from './settings';
import { goesOn } from './shortcut';
import { decidedNot } from './usage';

/**
 * What Today can say about the phone. Android tells how long it was used, once
 * it was allowed to; an iPhone only that the question works, and how often
 * they decided not to open an app. Nothing of it leaves the phone.
 */
export type PhoneToday =
  /** Not set up here: there is only what it could do. */
  | { kind: 'invite' }
  /** `days`: the oldest first, the last one is today. `not`: how often they decided not to open an app today. */
  | { kind: 'used'; days: UseDay[]; not: number; status: PauseStatus }
  | { kind: 'asks'; not: number };

const INVITE: PhoneToday = { kind: 'invite' };

async function ask(): Promise<PhoneToday | null> {
  if (native) {
    const status = await native.status();
    if (!status.use) return INVITE;
    return { kind: 'used', days: JSON.parse(await native.use(DAYS)) as UseDay[], not: decidedNot(status.turnedBack, today()), status };
  }
  if (apple) {
    const status = await apple.status();
    if (status.allowed && status.chosen.length) return { kind: 'asks', not: decidedNot(status.turnedBack, today()) };
  }
  // An automation of theirs from before goes on until they choose in Apple's list. Nobody is led to make one
  const older = goesOn(usePauseSettings.getState().settings) ? await shortcut?.shortcutStatus() : null;
  if (older?.ran) return { kind: 'asks', not: decidedNot(older.turnedBack, today()) };
  return canPause ? INVITE : null;
}

/** Asked on every return to the page. Null until the phone answered, and where there is no screen time. */
export function usePhoneToday(): PhoneToday | null {
  const [phone, setPhone] = useState<PhoneToday | null>(null);
  const [asked, setAsked] = useState(0);
  const has = useCanPause();
  const again = useCallback(() => setAsked((n) => n + 1), []);
  useFocusEffect(again);
  useEffect(() => {
    if (!has) return undefined;
    const sub = AppState.addEventListener('change', (state) => state === 'active' && again());
    return () => sub.remove();
  }, [again, has]);
  useEffect(() => {
    if (!has || !asked) return undefined;
    let here = true;
    void ask().then(
      (next) => here && setPhone(next),
      // A phone that doesn't answer says nothing: no figure is better than a wrong one
      () => undefined
    );
    return () => {
      here = false;
    };
  }, [asked, has]);
  return has ? phone : null;
}

export interface Said {
  title: string;
  words: string;
  /** Something keeps it from working. */
  wrong?: true;
}

const listed = (names: readonly string[]) => (names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? ''));

/** What happens when they open an app, and never that it's asked when it isn't (health.ts). */
export function rulesToday(status: PauseStatus, settings: Pick<PauseSettings, 'on' | 'apps' | 'limits'>, not: number, now: number): Said {
  const ids = settings.on ? Object.keys(settings.apps) : [];
  if (!ids.length) return { title: 'Let an app ask you first', words: 'Or give it a time for the day.' };
  const trouble = troubleOf(status, settings, now)?.kind;
  if (trouble === 'over' || trouble === 'missed') return { title: 'Your apps don’t ask you yet', words: 'Your phone holds it back. See how to put it right.', wrong: true };
  const limited = ids.filter((id) => settings.limits[id]).length;
  const asking = ids.length - limited;
  const asks = asking ? (asking === 1 ? '1 app asks you before it opens' : `${asking} apps ask you before they open`) : null;
  const has = limited ? (limited === 1 ? '1 app has a time for the day' : `${limited} apps have a time for the day`) : null;
  const names = listed(ids.map((id) => settings.apps[id]!).filter(Boolean));
  const left = notWords(not);
  return { title: asks ?? has!, words: asks && has ? `${has}.${left ? ` ${left}` : ''}` : (left ?? names) };
}

/** Said as something they did, and nothing at all when they didn't. */
export const notWords = (not: number): string | null => (not ? (not === 1 ? 'Once today you decided not to open one.' : not === 2 ? 'Twice today you decided not to open one.' : `${not} times today you decided not to open one.`) : null);
