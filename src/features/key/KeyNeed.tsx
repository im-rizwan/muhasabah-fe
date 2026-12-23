import { router } from 'expo-router';
import { Notice } from '@/components/ui/Notice';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { keep } from '@/ledger/here';
import type { KeepState } from '@/ledger/keep';
import { RECOVERY_HREF } from './home';
import { useConfirmed } from './useConfirmed';
import { records } from './words';

const DAY = 86_400_000;
/** After this long without having typed it back, one reminder on Today. */
const REMIND_AFTER = 7 * DAY;
/** A copy follows within hours, or with the nightly one where there was one already that day. */
const COPIED_AFTER = 1.2 * DAY;

export type KeyNeed = 'theirs' | 'leaving' | 'password' | 'elsewhere' | 'full' | 'unused' | 'changing' | 'copy' | 'restored' | 'damaged' | 'missing' | 'check';
type At = 'today' | 'recovery';

/** What about the key or the records needs the person, or a word: the most pressing one. Today shows only what they can do something about. */
export function keyNeed(state: KeepState, at: At, now: number): KeyNeed | null {
  if (state.standing !== 'open' || state.apart) return null;
  if (state.leaving) return state.behind ? 'theirs' : 'leaving';
  if (state.wantsPassword) return 'password';
  if (state.behind === 'elsewhere') return 'elsewhere';
  if (state.full) return 'full';
  if (state.unused) return 'unused';
  if (at === 'today') return !state.codeKept && state.codeShown !== null && now - state.codeShown > REMIND_AFTER ? 'check' : null;
  if (state.changingKey) return 'changing';
  if (state.newKeyAt && now - state.newKeyAt < COPIED_AFTER) return 'copy';
  if (state.restored) return 'restored';
  return state.damaged ? 'damaged' : state.missing ? 'missing' : null;
}
export const useKeyNeed = (at: At): KeyNeed | null => keep.state((s) => keyNeed(s, at, Date.now()));

/** `onNewKey`: asks for a new key, the only thing that lets go of what never got here. */
export function KeyNeedNotice({ at = 'today', onNewKey }: { at?: At; onNewKey?: () => void }) {
  const need = useKeyNeed(at);
  const { leaving, damaged, missing } = keep.state();
  const confirmed = useConfirmed();
  const open = at === 'today' ? { actionLabel: 'Open', onAction: () => router.push(RECOVERY_HREF) } : null;
  const goOn = (label: string) => ({ actionLabel: confirmed.busy ? 'One moment' : label, onAction: () => void (confirmed.busy ? undefined : confirmed.run(() => keep.goOn())) });
  const notice = () => {
    switch (need) {
      case 'theirs':
        return (
          <Notice icon="lock" title="Your newest code has to go back in place" {...(open ?? goOn('Put it back'))}>
            {`Our server lost it, and your other devices went on with the code before. They have ${records(leaving).toLowerCase()} more than this one. They keep all of it, and add it here once you type your newest code there.`}
          </Notice>
        );
      case 'leaving':
        return (
          <Notice icon="lock" title="Your new code is waiting for you" {...(open ?? { ...goOn(leaving === 1 ? 'Go on without it' : 'Go on without them'), secondaryLabel: 'Keep my old code', onSecondary: () => void keep.stay() })}>
            {`${records(leaving)} can’t come along, because this device can’t open ${leaving === 1 ? 'it' : 'them'}. Another device of yours may. Until you decide, your old code counts.`}
          </Notice>
        );
      case 'password':
        return (
          <Notice icon="lock" title="One step is left for your key" {...goOn('Continue')}>
            It needs your password once. Everything you log is safe on this device meanwhile.
          </Notice>
        );
      case 'elsewhere':
        return (
          <Notice icon="alert" title="Open Muhasabah on your other device">
            Our server lost your newest key, and this device doesn’t have everything needed to put it back. What you log here is kept, and goes up once your other device has been online.
          </Notice>
        );
      case 'full':
        return (
          <Notice icon="alert" title="Your account has no room left">
            New entries stay on this device for now. Please write to us, so that we can make room.
          </Notice>
        );
      case 'unused':
        return (
          <Notice icon="alert" title="Don’t keep the code you just wrote down" {...open}>
            It isn’t used: another device made one meanwhile, or it took too long. Cross it out, and check which code you have.
          </Notice>
        );
      case 'changing':
        return (
          <Notice icon="lock" title="Locking everything with your new key">
            It goes on by itself while the app is open. Until it’s done, your old code counts.
          </Notice>
        );
      case 'copy':
        return (
          <Notice icon="clock" title="Stay signed in here for a day">
            Our safety copy doesn’t know your new code yet.
          </Notice>
        );
      case 'restored':
        return (
          <Notice icon="check" title="Our server was brought back from a copy">
            This device has added what was missing there.
          </Notice>
        );
      case 'damaged':
        return (
          <Notice icon="alert" title={`${records(damaged)} can’t be opened`}>
            They came to this device damaged. If another device of yours shows those days, open Muhasabah there while it’s connected.
          </Notice>
        );
      case 'missing':
        return (
          <Notice icon="alert" title={`${records(missing)} never got here`} {...(onNewKey ? { actionLabel: 'Make a new key', onAction: onNewKey } : null)}>
            {`Another device of yours may have ${missing === 1 ? 'it' : 'them'}: open Muhasabah there while it’s connected. If you have no other device, a new key lets you go on without ${missing === 1 ? 'it' : 'them'}.`}
          </Notice>
        );
      case 'check':
        return (
          <Notice icon="lock" title="Do you still have your recovery code?" {...open!} actionLabel="Check it">
            Type it once, so you know that it works. Without it, nobody can open your entries on a new device.
          </Notice>
        );
      default:
        return null;
    }
  };
  return (
    <>
      {notice()}
      {confirmed.failed ? <Notice {...fallbackNotice(confirmed.failed)} /> : null}
      {confirmed.sheet}
    </>
  );
}
