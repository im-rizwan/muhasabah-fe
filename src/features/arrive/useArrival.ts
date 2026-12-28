import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { authApi } from '@/api/auth';
import { isApiError } from '@/api/errors';
import { arrivalApi } from '@/api/vault';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
import { deviceCipher } from '@/vault/device-cipher';
import { Arrival, type Left } from '@/vault/scan';

/** How often this device asks whether a phone has said yes. */
export const ASK_EVERY_MS = 2_000;
/** A page that is left open makes this many codes, about ten minutes, and then waits for a tap. It must not keep the server awake. */
export const MOST_CODES = 5;

export type ArrivalView =
  | { is: 'making' }
  | { is: 'showing'; text: string }
  | { is: 'scanned' }
  /** A phone said yes. Is it their account? */
  | { is: 'asking'; left: Left }
  | { is: 'coming'; left: Left }
  /** Nobody scanned it for ten minutes. */
  | { is: 'resting' }
  /** The phone said yes, and then something didn't fit. */
  | { is: 'stopped'; why: 'other-account' | 'run-out' | 'said-no' | 'broken' }
  /** This server doesn't know it yet. */
  | { is: 'unknown' }
  | { is: 'failed'; error: unknown };

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const inFront = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

/**
 * The new device's side of a scan. Nothing of it is written anywhere: the
 * secrets are in memory until this page is left. `onIn` is called once this
 * device is signed in, whether or not the entries opened.
 */
export function useArrival(onIn: () => void): { view: ArrivalView; again: () => void; yes: (forNow: boolean) => Promise<void>; no: () => void } {
  const [view, setView] = useState<ArrivalView>({ is: 'making' });
  const [round, setRound] = useState(0);
  const arrival = useRef<Arrival | null>(null);

  useEffect(() => {
    let left = false;
    const show = (next: ArrivalView) => {
      if (!left) setView(next);
    };
    /** One code, until it is used or runs out. True when the next one should show. */
    const one = async (): Promise<boolean> => {
      const mine = new Arrival(deviceCipher()!, arrivalApi);
      await mine.begin();
      if (left) {
        void mine.end();
        return false;
      }
      arrival.current = mine;
      show({ is: 'showing', text: mine.text });
      let scanned = false;
      while (!left) {
        await pause(ASK_EVERY_MS);
        if (left || !inFront()) continue;
        // Without a connection for a moment the code still counts, so it goes on showing
        const step = await mine.look().catch((error: unknown) => {
          if (isApiError(error)) return null;
          throw error;
        });
        if (!step || left) continue;
        if (step.is === 'ready') {
          show({ is: 'asking', left: step.left });
          return false;
        }
        if (step.is === 'over') {
          arrival.current = null;
          if (scanned) show({ is: 'stopped', why: 'run-out' });
          return !scanned;
        }
        if (step.is === 'scanned' && !scanned) {
          scanned = true;
          show({ is: 'scanned' });
        }
      }
      return false;
    };
    const all = async () => {
      show({ is: 'making' });
      for (let n = 0; n < MOST_CODES; n++) if (!(await one())) return;
      show({ is: 'resting' });
    };
    all().catch((error: unknown) => {
      if (isApiError(error)) show(error.status === 404 ? { is: 'unknown' } : { is: 'failed', error });
      else show({ is: 'stopped', why: 'broken' });
    });
    return () => {
      left = true;
      void arrival.current?.end();
      arrival.current = null;
    };
  }, [round]);

  const again = useCallback(() => setRound((n) => n + 1), []);
  const no = useCallback(() => {
    void arrival.current?.end();
    arrival.current = null;
    setView({ is: 'stopped', why: 'said-no' });
  }, []);

  const yes = async (forNow: boolean): Promise<void> => {
    const mine = arrival.current;
    if (view.is !== 'asking' || !mine) return;
    const { left } = view;
    setView({ is: 'coming', left });
    try {
      const auth = useAuthStore.getState();
      const before = auth.status === 'signedIn';
      if (!before) {
        const answer = await mine.enter();
        if (!answer) return setView({ is: 'stopped', why: 'run-out' });
        // The phone says whose entries these are, and the server whose session this is. Both have to say the same
        if (answer.user.email.toLowerCase() !== left.email.toLowerCase()) {
          await authApi.logout(answer.tokens.refreshToken).catch(() => undefined);
          void mine.end();
          return setView({ is: 'stopped', why: 'broken' });
        }
        await auth.startSession(answer);
      }
      const opened = await keep.unlockScanned(left, { forNow });
      void mine.end();
      arrival.current = null;
      if (!opened && before) return setView({ is: 'stopped', why: 'other-account' });
      // Not opened: another key took its place in these minutes. The next page asks for a code
      onIn();
    } catch (error) {
      // Signed in by now or not: the same button goes on from there
      setView({ is: 'asking', left });
      throw error;
    }
  };
  return { view, again, yes, no };
}
