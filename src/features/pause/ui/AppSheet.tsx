import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { LIMITS } from '../limits';
import type { PauseSettings } from '../settings';
import { minutesWords } from '../usage';

const OPTIONS = [{ value: '0', label: 'No limit' }, ...LIMITS.map((n) => ({ value: String(n), label: `${minutesWords(n)} a day` }))];

interface AppSheetProps {
  id: string | null;
  settings: PauseSettings;
  onChange: (next: Partial<PauseSettings>) => void;
  onClose: () => void;
}

/** One chosen app: a pause before it, how much of it a day has, or neither. */
export function AppSheet({ id, settings, onChange, onClose }: AppSheetProps) {
  // The closing sheet still says whose it was
  const last = useRef(id);
  useEffect(() => {
    if (id) last.current = id;
  }, [id]);
  const app = id ?? last.current ?? '';
  const limit = settings.limits[app] ?? 0;
  const pauses = !settings.noPause.includes(app);

  function remove() {
    const { [app]: _name, ...apps } = settings.apps;
    const { [app]: _limit, ...limits } = settings.limits;
    onClose();
    onChange({ apps, limits, noPause: settings.noPause.filter((x) => x !== app) });
  }

  return (
    <Sheet
      visible={id !== null}
      size="large"
      title={settings.apps[app] ?? ''}
      onClose={onClose}
      actions={
        <Button variant="danger-quiet" block onPress={remove}>
          Take it off the list
        </Button>
      }
    >
      <Switch
        label="Pause before it"
        description={pauses ? undefined : 'It opens at once, until its limit is reached.'}
        checked={pauses}
        onChange={(on) => onChange({ noPause: on ? settings.noPause.filter((x) => x !== app) : [...settings.noPause, app] })}
        style={{ maxWidth: '100%' }}
      />
      <SectionTitle>Daily limit</SectionTitle>
      <RadioGroup
        label="Daily limit"
        value={String(limit)}
        options={OPTIONS}
        onChange={(n) => {
          onClose();
          onChange({ limits: { ...settings.limits, [app]: Number(n) } });
        }}
      />
      <Text variant="caption" color="inkMuted">
        Once it’s reached, the app stays closed until tomorrow. You’re told five minutes before, and once a day you can take two minutes to finish. If you do need it, opening it takes a minute.
      </Text>
    </Sheet>
  );
}
