import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { today } from '@/features/shared/dates';
import { limitsOf, loosens, SLOW_SECONDS } from '../limits';
import { usePauseSettings, type PauseSettings } from '../settings';

/**
 * Changes the settings. A change that gives more time than they allowed
 * themselves waits a minute first: long enough to be a decision and not the
 * moment's wish, and it's always possible.
 */
export function useSlowly() {
  const { settings, change } = usePauseSettings();
  const [wanted, setWanted] = useState<Partial<PauseSettings> | null>(null);
  const [left, setLeft] = useState(SLOW_SECONDS);
  const waiting = wanted !== null;
  useEffect(() => {
    if (!waiting) return;
    setLeft(SLOW_SECONDS);
    // By the clock: a phone that was busy, or asleep, doesn't make it longer
    const from = Date.now();
    const timer = setInterval(() => setLeft(Math.max(0, SLOW_SECONDS - Math.floor((Date.now() - from) / 1000))), 500);
    return () => clearInterval(timer);
  }, [waiting]);

  const [after, setAfter] = useState<(() => void) | null>(null);
  /** `then`: for a change that can't be seen from here (Apple's list): it waits whenever there is a limit. */
  const ask = (next: Partial<PauseSettings>, then?: () => void) => {
    const day = today();
    if (then ? Object.keys(limitsOf(settings, day)).length > 0 : loosens(settings, { ...settings, ...next }, day)) {
      setAfter(() => then ?? null);
      return setWanted(next);
    }
    change(next);
    then?.();
  };
  const sheet = (
    <Sheet
      visible={waiting}
      title="More time than you chose"
      onClose={() => setWanted(null)}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={() => setWanted(null)}>
            Keep my limit
          </Button>
          <Button
            size="lg"
            block
            disabled={left > 0}
            onPress={() => {
              if (wanted) change(wanted);
              setWanted(null);
              after?.();
            }}
          >
            {left > 0 ? `Change it in ${left}` : 'Change it'}
          </Button>
        </>
      }
    >
      <Text>You set this limit yourself, so changing it takes a minute. Until then it stays as it is.</Text>
    </Sheet>
  );
  return { ask, sheet };
}
