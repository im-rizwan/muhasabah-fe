import { differenceInCalendarDays } from 'date-fns';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Notice } from '@/components/ui/Notice';
import { LinkButton } from '@/components/ui/TextLink';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { keep } from '@/ledger/here';
import { Lacking, type KeepState } from '@/ledger/keep';
import { RECOVERY_HREF, UNLOCK_HREF } from './home';
import { useConfirmed } from './useConfirmed';
import { earlier, records } from './words';

const DAY = 86_400_000;
/** After this long without having typed it back, one reminder on Today. */
const REMIND_AFTER = 7 * DAY;
/**
 * Signing up shows no recovery code. Today asks to save one on this day after
 * it, and again this many days after "Later". Sooner in a browser: it can lose
 * its storage any week, and then nobody can open what was logged.
 */
const ASK = { phone: { day: 3, again: 7 }, browser: { day: 2, again: 1 } } as const;
const daysBetween = (from: number, to: number) => differenceInCalendarDays(to, from);
/** A copy follows within hours, or with the nightly one where there was one already that day. */
const COPIED_AFTER = 1.2 * DAY;

export type KeyNeed = 'apart' | 'theirs' | 'leaving' | 'password' | 'elsewhere' | 'full' | 'unused' | 'changing' | 'copy' | 'restored' | 'damaged' | 'missing' | 'save' | 'check';
type At = 'today' | 'recovery';

/** What about the key or the records needs the person, or a word: the most pressing one. Today shows only what they can do something about. */
export function keyNeed(state: KeepState, at: At, now: number): KeyNeed | null {
  if (state.standing !== 'open') return null;
  // Settings has a page of its own for it (RecoveryScreen)
  if (state.apart) return at === 'today' && !closedToday(state, now) ? 'apart' : null;
  if (state.leaving) return state.behind ? 'theirs' : 'leaving';
  if (state.wantsPassword) return 'password';
  if (state.behind === 'elsewhere') return 'elsewhere';
  if (state.full) return 'full';
  if (state.unused) return 'unused';
  if (at === 'today') return aboutCode(state, now);
  if (state.changingKey) return 'changing';
  if (state.newKeyAt && now - state.newKeyAt < COPIED_AFTER) return 'copy';
  if (state.restored) return 'restored';
  return state.damaged ? 'damaged' : state.missing ? 'missing' : null;
}
/** Closed on this very calendar day. With the clock put back it shows again, sooner than not at all. */
function closedToday({ apartClosed }: KeepState, now: number): boolean {
  return apartClosed !== null && daysBetween(apartClosed, now) === 0;
}
function aboutCode({ codeKept, codeShown, codeMark, codeLater, code, hasKey, toLose }: KeepState, now: number): 'save' | 'check' | null {
  if (codeMark === 'unseen') {
    const ask = hasKey ? ASK.phone : ASK.browser;
    const time = codeLater === null || daysBetween(codeLater, now) >= ask.again;
    // Nothing made, nothing to lose yet
    return toLose && codeShown !== null && daysBetween(codeShown, now) >= ask.day - 1 && time ? 'save' : null;
  }
  // They were shown one and left without saying that they have it: the same one, or whether they do
  if (codeMark === 'shown') return code ? 'save' : 'check';
  return !codeKept && codeShown !== null && now - codeShown > REMIND_AFTER ? 'check' : null;
}
/** Nobody has a recovery code yet, so nothing may tell them that they'll need theirs. */
export const useNoCode = (): boolean => keep.state((s) => s.codeMark === 'unseen');
export const useKeyNeed = (at: At): KeyNeed | null => keep.state((s) => keyNeed(s, at, Date.now()));

/** Before the app says that nobody has a code: another device of theirs may have made one meanwhile. */
export function useAskUnseen(on: boolean): void {
  useEffect(() => {
    if (on) void keep.askUnseen();
  }, [on]);
}

/** Straight to the code: their password first, if they haven't just given it. */
function useSaveCode() {
  const confirmed = useConfirmed();
  const save = () =>
    void confirmed.run(async () => {
      try {
        await keep.firstCode();
      } catch (e) {
        // Settings asks what to do about records that aren't here
        if (!(e instanceof Lacking)) throw e;
      }
      router.push(RECOVERY_HREF);
    });
  return { save, confirmed };
}

/** Whether a browser offers the code before it asks for it. Someone may log on one day only, and Safari clears a site after a week without a visit. */
export const offersEarly = (state: KeepState, now: number): boolean =>
  state.standing === 'open' && !state.apart && !state.hasKey && !state.joined && state.codeMark === 'unseen' && state.toLose && keyNeed(state, 'today', now) === null;

/** The last line on Today in a browser, in the days before the card: there for whoever looks, and nobody has to. */
export function SaveCodeEarly() {
  const on = keep.state((s) => offersEarly(s, Date.now()));
  const { save, confirmed } = useSaveCode();
  if (!on && !confirmed.busy) return null;
  return (
    <>
      <LinkButton variant="caption" align="center" onPress={() => (confirmed.busy ? undefined : save())}>
        {confirmed.busy ? 'One moment' : 'Save your recovery code now'}
      </LinkButton>
      {confirmed.failed ? <Notice {...fallbackNotice(confirmed.failed)} /> : null}
      {confirmed.sheet}
    </>
  );
}

/**
 * They started again on this device: until when that can be undone, and how.
 * On Today (with `onClose`) it is short and goes for the day. In Settings,
 * Recovery code, it stands in full until it is settled.
 */
export function ApartNotice({ due, onClose }: { due: string | null | undefined; onClose?: () => void }) {
  const back = { actionLabel: 'Get them back', onAction: () => router.push(UNLOCK_HREF) };
  if (onClose) return <Notice icon="clock" title={earlier(due)} {...back} secondaryLabel="Close for today" onSecondary={onClose} />;
  return (
    <Notice icon="clock" title={earlier(due)} {...back}>
      {due === null
        ? 'Another device of yours kept them. Open them here, and they join what you’ve logged since.'
        : due
          ? 'Until then you can stop it on a phone or browser that has them, or open them here.'
          : 'Your earlier entries are erased 14 days after that. Until then you can stop it on a phone or browser that has them, or open them here.'}
    </Notice>
  );
}

/** `onNewKey`: asks for a new key, the only thing that lets go of what never got here. */
export function KeyNeedNotice({ at = 'today', onNewKey }: { at?: At; onNewKey?: () => void }) {
  const need = useKeyNeed(at);
  const { leaving, damaged, missing, hasKey, codeMark, joined, apart } = keep.state();
  const { save: saveCode, confirmed } = useSaveCode();
  useAskUnseen(need === 'save');
  const open = at === 'today' ? { actionLabel: 'Open', onAction: () => router.push(RECOVERY_HREF) } : null;
  const goOn = (label: string) => ({ actionLabel: confirmed.busy ? 'One moment' : label, onAction: () => void (confirmed.busy ? undefined : confirmed.run(() => keep.goOn())) });
  const notice = () => {
    switch (need) {
      case 'save':
        // A browser can make a code only with a new key, and the phone that let it in would have to ask for it
        if (joined && !hasKey) {
          return (
            <Notice icon="lock" title="You don’t have a recovery code yet" {...open!} actionLabel="How to save one" secondaryLabel="Later" onSecondary={() => void keep.codeCanWait()}>
              If you lose your phone, nobody can open what you’ve logged. On your phone, open Settings, Recovery code, and save one.
            </Notice>
          );
        }
        return (
          <Notice
            icon="lock"
            title={hasKey ? 'If you ever lose this phone' : 'If this browser ever forgets you'}
            actionLabel={confirmed.busy ? 'One moment' : 'Save it now'}
            onAction={confirmed.busy ? undefined : saveCode}
            {...(codeMark === 'unseen' && !confirmed.busy ? { secondaryLabel: 'Later', onSecondary: () => void keep.codeCanWait() } : null)}
          >
            {hasKey
              ? 'What you’ve logged is locked, and only you have the key. Save one code, once, and a new phone can open it too.'
              : 'What you’ve logged is locked, and only you have the key. A browser can clear it by itself. Save one code, once, and any device can open what you’ve logged.'}
          </Notice>
        );
      case 'apart':
        return <ApartNotice due={apart?.due} onClose={() => void keep.apartCanWait()} />;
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
