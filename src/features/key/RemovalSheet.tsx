import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { fallbackNotice } from '@/features/auth/fallback-errors';
import { answersHere } from '@/api/client';
import type { Waits } from '@/api/vault';
import { keep } from '@/ledger/here';
import type { Keep } from '@/ledger/keep';
import { lastKeptStore } from '@/services/tokens';
import { useAuthStore } from '@/store/auth';
import { dayOf } from './words';

/** The buttons say what each does: whoever asked for it by mistake was the one, so "It was me" fitted the wrong one. */
function words(waits: Waits): { title: string; body: string; keep: string; go: string } {
  if (waits.removalDue && waits.kind === 'account') return { title: `Your account will be deleted on ${dayOf(waits.removalDue)}`, body: 'Someone who signed in without your code asked for this. Everything you’ve logged would be gone.', keep: 'Keep my account', go: 'Delete it' };
  // What support put back at someone's request: with it, the code from then would count again
  if (waits.kind === 'put_back') return { title: `An earlier copy takes over on ${dayOf(waits.removalDue!)}`, body: 'Someone wrote to us and asked for it. Your earlier recovery code would count again, and not the one you have now.', keep: 'Keep it as it is', go: 'Take the earlier copy' };
  if (waits.removalDue) return { title: `Your entries will be erased on ${dayOf(waits.removalDue)}`, body: 'Someone signed in without your code, and asked to begin again with nothing.', keep: 'Keep my entries', go: 'Erase them' };
  return { title: `Your account gets another email on ${dayOf(waits.emailChangeDue!)}`, body: 'Someone who signed in without your code asked for this.', keep: 'Keep my email', go: 'Change it' };
}

/**
 * Someone without the key asked for something that would take the history or
 * the account away. It waits 14 days, and this device can stop it, also when
 * it was signed out by a new password. Asked for at every start.
 */
export function RemovalSheet() {
  const status = useAuthStore((s) => s.status);
  const open = keep.state((s) => s.standing === 'open' && !s.apart);
  const [found, setFound] = useState<{ waits: Waits; by: Pick<Keep, 'stop'> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<unknown>(null);

  useEffect(() => {
    if (!answersHere() || (status !== 'signedOut' && !(status === 'signedIn' && open))) return undefined;
    let live = true;
    void (async () => {
      const id = status === 'signedOut' ? await lastKeptStore.get() : null;
      const by = status === 'signedIn' ? keep : id ? await keep.guard(id) : null;
      const waits = await by?.waits();
      if (live && by && waits) setFound({ waits, by });
      // It asks again at the next start
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [status, open]);

  const stop = async () => {
    setBusy(true);
    setTrouble(null);
    try {
      await found!.by.stop();
      setFound(null);
      toast.show({ message: 'Stopped. Nothing changes.', icon: 'check' });
    } catch (e) {
      setTrouble(e);
    } finally {
      setBusy(false);
    }
  };
  // It goes on by itself on that day, and until then this is asked at every start
  const letItGo = () => {
    const { removalDue, emailChangeDue } = found!.waits;
    setFound(null);
    toast.show({ message: `That happens on ${dayOf((removalDue ?? emailChangeDue)!)}. Until then you can still keep things as they are.` });
  };
  const { title, body, keep: stay, go } = found ? words(found.waits) : { title: '', body: '', keep: '', go: '' };
  return (
    <Sheet
      visible={!!found}
      title={title}
      actions={
        <>
          <Button variant="primary" size="lg" block loading={busy} onPress={() => void stop()}>
            {stay}
          </Button>
          <Button variant="danger-quiet" size="lg" block disabled={busy} onPress={letItGo}>
            {go}
          </Button>
        </>
      }
    >
      <Text color="inkMuted">{body}</Text>
      <Text color="inkMuted">If you didn’t mean this, or it wasn’t you, press “{stay}”. If it wasn’t you, change your password too, and the password of your email.</Text>
      {trouble ? <Notice {...fallbackNotice(trouble)} /> : null}
    </Sheet>
  );
}
