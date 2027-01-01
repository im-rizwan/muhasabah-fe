import { useState } from 'react';
import { askPhone } from '../phone';
import { useReminderSettings } from '../settings';

/** "Turn on reminders": the phone asks its own question, and the choice is kept whatever it hears. */
export function useTurnOn(onDone?: () => void) {
  const change = useReminderSettings((s) => s.change);
  const [asking, setAsking] = useState(false);

  async function turnOn() {
    setAsking(true);
    // Kept on even if the phone says no: Settings then shows how to allow it, and nothing here asks again
    const allowed = await askPhone();
    change({ on: true, offered: true });
    setAsking(false);
    onDone?.();
    return allowed;
  }

  function notNow() {
    change({ offered: true });
    onDone?.();
  }

  return { turnOn, notNow, asking };
}
