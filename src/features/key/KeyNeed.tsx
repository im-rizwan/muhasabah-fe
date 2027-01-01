import { differenceInCalendarDays } from 'date-fns';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Notice } from '@/components/ui/Notice';
import { LinkButton } from '@/components/ui/TextLink';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { localDay } from '@/features/today/date';
import type { TodayNote } from '@/features/today/notes';
import { keep } from '@/ledger/here';
import { Lacking, type KeepState } from '@/ledger/keep';
import { RECOVERY_HREF, UNLOCK_HREF } from './home';
import { useConfirmed } from './useConfirmed';
import { dayOf, earlier, records } from './words';

const DAY = 86_400_000;
/** After this long without having typed it back, one reminder on Today. */
const REMIND_AFTER = 7 * DAY;
/**
 * Signing up shows no recovery code. Today asks to save one from this day on.
 * Sooner in a browser: it can lose its storage any week, and then nobody can
 * open what was logged. Closed, it asks again after that many days, and until it's done it is the
 * last line on Today: whoever loses their only device without a code loses
 * every entry.
 */
const ASK = { phone: { day: 3, again: 7 }, browser: { day: 2, again: 1 } } as const;
const daysBetween = (from: number, to: number) => differenceInCalendarDays(to, from);
/** A copy follows within hours, or with the nightly one where there was one already that day. */
const COPIED_AFTER = 1.2 * DAY;

export type KeyNeed = 'theirs' | 'leaving' | 'password' | 'elsewhere' | 'full' | 'unused' | 'changing' | 'copy' | 'restored' | 'damaged' | 'missing' | 'save' | 'check';
type At = 'today' | 'recovery';

/** What about the key or the records needs the person, or a word: the most pressing one. Today shows only what they can do something about. */
export function keyNeed(state: KeepState, at: At, now: number): KeyNeed | null {
  if (state.standing !== 'open') return null;
  // Settings has a page of its own for it (RecoveryScreen)
  if (state.apart && !state.apart.own) return null;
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
function aboutCode({ codeKept, codeShown, codeMark, code, hasKey, toLose, apart }: KeepState, now: number): 'save' | 'check' | null {
  if (codeMark === 'unseen') {
    // They lost one before, and were promised another
    if (apart) return 'save';
    const { day } = hasKey ? ASK.phone : ASK.browser;
    // Nothing made, nothing to lose yet
    return toLose && codeShown !== null && daysBetween(codeShown, now) >= day - 1 ? 'save' : null;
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

const SAVE_NOW = 'Save your recovery code now';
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
        {confirmed.busy ? 'One moment' : SAVE_NOW}
      </LinkButton>
      {confirmed.failed ? <Notice {...fallbackNotice(confirmed.failed)} /> : null}
      {confirmed.sheet}
    </>
  );
}

/**
 * They started again on this device, and have no new code yet: why, and what
 * that means for what they log. With `own` there is one, or the page offers it.
 */
export function NoCodeYet() {
  const { apart, failed } = keep.state();
  const [busy, setBusy] = useState(false);
  const makeOne = async () => {
    setBusy(true);
    await keep.beginHere();
    setBusy(false);
  };
  if (!apart || apart.own) return null;
  const by = apart.due ? ` That is on ${dayOf(apart.due)} at the latest.` : '';
  if (apart.why === 'other') {
    return (
      <Notice icon="lock" title="Another device has your new code" actionLabel="Type that code" onAction={getBack} secondaryLabel={busy ? 'One moment' : 'Make one here instead'} onSecondary={() => void (busy ? undefined : makeOne())}>
        You started again on two devices, and that one was first. Type its code here, and both save to the same place. If you don’t have it any more, make one here.
      </Notice>
    );
  }
  if (apart.why === 'full') {
    return (
      <Notice icon="lock" title="No new code for now">
        {`You’ve started again several times in the last days, and each new start waits for the one before.${apart.due ? ` You get a new code here on ${dayOf(apart.due)}.` : ' Please write to us, so that we can make room.'}`}
      </Notice>
    );
  }
  return (
    <Notice icon="lock" title={failed ? 'You get your new code once you’re online' : 'Your new code is on its way'}>
      {apart.why === 'server' && !failed ? `Our server can’t make it yet. It’s here as soon as it can.${by}` : 'We make it as soon as this device reaches our server, and then it’s here.'}
    </Notice>
  );
}

/** They started again on this device: until when that can be undone, and how. Settings, Recovery code, has it in full until it is settled. */
export function ApartNotice({ due }: { due: string | null | undefined }) {
  return (
    <Notice icon="clock" title={earlier(due)} actionLabel="Get them back" onAction={getBack}>
      {due === null
        ? 'Open them here with your earlier code, and they join what you’ve logged since.'
        : due
          ? 'Until then you can stop it on a phone or browser that has them, or open them here.'
          : 'Your earlier entries are erased 14 days after that. Until then you can stop it on a phone or browser that has them, or open them here.'}
    </Notice>
  );
}
const getBack = () => router.push(UNLOCK_HREF);
/**
 * On Today it is one line before all others. Closing it answers nothing: it is
 * back the next day, and at once when something about it changed. Only a new
 * code that they haven't kept yet comes before it.
 */
const apartNote = (due: string | null | undefined, today: string, now: boolean): TodayNote => ({
  id: `apart:${due}:${today}`, now, icon: 'clock', title: earlier(due), words: '', action: 'Get them back', onAction: getBack, after: 'Get your earlier entries back',
});

/** What a note on Today says about it, and what its press does. The page it leads to has the whole of it. */
export function useKeyNote(): { note: TodayNote | null; apart: TodayNote | null; sheet: ReactNode } {
  const { apart } = keep.state();
  const first = useKeyNeed('today') === 'save';
  return { ...useNeedNote(), apart: apart ? apartNote(apart.due, localDay(new Date()), !first) : null };
}
function useNeedNote(): { note: TodayNote | null; sheet: ReactNode } {
  const need = useKeyNeed('today');
  const { leaving, hasKey, joined } = keep.state();
  const { save, confirmed } = useSaveCode();
  useAskUnseen(need === 'save');
  if (!need) return { note: null, sheet: confirmed.sheet };
  const open = () => router.push(RECOVERY_HREF);
  const saves = need === 'save' && (hasKey || !joined);
  const note: TodayNote = { id: `key:${need}`, icon: 'lock', again: need === 'save' && !hasKey ? ASK.browser.again : ASK.phone.again, onAction: open, ...about(need, { hasKey, joined, records: records(leaving).toLowerCase() }) };
  if (saves) note.onAction = save;
  if (need === 'password') note.onAction = () => void confirmed.run(() => keep.goOn());
  if (confirmed.busy) return { note: { ...note, action: 'One moment', onAction: () => undefined }, sheet: confirmed.sheet };
  if (confirmed.failed) {
    const { title, children } = fallbackNotice(confirmed.failed);
    return { note: { ...note, icon: 'alert', title: title!, words: String(children), action: 'Try again' }, sheet: confirmed.sheet };
  }
  return { note, sheet: confirmed.sheet };
}

type Says = Pick<TodayNote, 'title' | 'words' | 'action' | 'after'> & Partial<Pick<TodayNote, 'icon'>>;
const LOOK = 'Look at your recovery code';
function about(need: KeyNeed, { hasKey, joined, records: some }: { hasKey: boolean; joined: boolean; records: string }): Says {
  switch (need) {
    case 'save':
      // A browser can make a code only with a new key, and the phone that let it in would have to ask for it
      if (joined && !hasKey) return { title: 'You don’t have a recovery code yet', words: 'If you lose your phone, nobody can open your entries.', action: 'How to save one', after: 'How to save a recovery code' };
      return hasKey
        ? { title: 'If you ever lose this phone', words: 'One code opens your entries on a new one.', action: 'Save it now', after: SAVE_NOW }
        : { title: 'If this browser ever forgets you', words: 'One code opens your entries again.', action: 'Save it now', after: SAVE_NOW };
    case 'theirs':
      return { title: 'Your newest code has to go back in place', words: 'Your other devices went on with the one before.', action: 'Open', after: LOOK };
    case 'leaving':
      return { title: 'Your new code is waiting for you', words: `This device can’t open ${some} yet.`, action: 'Choose', after: LOOK };
    case 'password':
      return { title: 'One step is left for your key', words: 'It needs your password once.', action: 'Continue', after: 'Finish the step for your key' };
    case 'elsewhere':
      return { icon: 'alert', title: 'Open Muhasabah on your other device', words: 'What you log here is kept, and goes up after that.', action: 'Why', after: 'Your entries wait for your other device' };
    case 'full':
      return { icon: 'alert', title: 'Your account has no room left', words: 'New entries stay on this device for now.', action: 'What to do', after: 'Your account has no room left' };
    case 'unused':
      return { icon: 'alert', title: 'Don’t keep the code you just wrote down', words: 'It isn’t used.', action: 'Check which code you have', after: 'Check which recovery code you have' };
    default:
      return { title: 'Do you still have your recovery code?', words: 'Type it once, so you know that it works.', action: 'Check it', after: 'Check your recovery code' };
  }
}

/** `onNewKey`: asks for a new key, the only thing that lets go of what never got here. */
export function KeyNeedNotice({ onNewKey }: { onNewKey?: () => void }) {
  const need = useKeyNeed('recovery');
  const { leaving, damaged, missing } = keep.state();
  const confirmed = useConfirmed();
  const goOn = (label: string) => ({ actionLabel: confirmed.busy ? 'One moment' : label, onAction: () => void (confirmed.busy ? undefined : confirmed.run(() => keep.goOn())) });
  const notice = () => {
    switch (need) {
      case 'theirs':
        return (
          <Notice icon="lock" title="Your newest code has to go back in place" {...goOn('Put it back')}>
            {`Our server lost it, and your other devices went on with the code before. They have ${records(leaving).toLowerCase()} more than this one. They keep all of it, and add it here once you type your newest code there.`}
          </Notice>
        );
      case 'leaving':
        return (
          <Notice icon="lock" title="Your new code is waiting for you" {...goOn(leaving === 1 ? 'Go on without it' : 'Go on without them')} secondaryLabel="Keep my old code" onSecondary={() => void keep.stay()}>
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
          <Notice icon="alert" title="Don’t keep the code you just wrote down">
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
