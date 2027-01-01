import { useState } from 'react';
import { View } from 'react-native';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { PhoneOnly } from '@/components/ui/PhoneOnly';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { ownTimes } from '@/features/reminders/own';
import { canRemind } from '@/features/reminders/phone';
import { useReminderSettings, type OwnReminder } from '@/features/reminders/settings';
import { useTurnOn } from '@/features/reminders/ui/useTurnOn';
import { space } from '@/theme';
import type { ItemDraft } from '../logic';
import { TimeRow } from './TimeRow';

/** Where the times start, by how often a day. */
const FIRST: Record<number, string[]> = {
  1: ['08:00'],
  2: ['08:00', '20:00'],
  3: ['08:00', '14:00', '20:00'],
  4: ['08:00', '12:00', '16:00', '20:00'],
  5: ['08:00', '11:00', '14:00', '17:00', '20:00'],
  6: ['08:00', '10:30', '13:00', '15:30', '18:00', '20:30'],
};
const NTH = ['First time', 'Second time', 'Third time', 'Fourth time', 'Fifth time', 'Sixth time'];
const fitting = (at: readonly string[], perDay: number) => FIRST[perDay]!.map((time, i) => at[i] ?? time);

/** The reminder of one thing in a list as its sheet holds it. It is kept when the thing is saved, for all of their phones. */
export function useThingReminder() {
  const { settings, change } = useReminderSettings();
  const { turnOn } = useTurnOn();
  const [draft, setDraft] = useState<OwnReminder | null>(null);
  const keep = (id: string, reminder: OwnReminder | null) => {
    const { [id]: was, ...rest } = ownTimes(useReminderSettings.getState().settings.own);
    if (!was && !reminder) return;
    change({ own: reminder ? { ...rest, [id]: reminder } : rest });
  };
  return {
    draft,
    setDraft,
    load: (id: string | null) => setDraft(id ? (ownTimes(settings.own)[id] ?? null) : null),
    save: (id: string, thing: Pick<ItemDraft, 'when' | 'perDay'>) => {
      const on = draft && thing.when;
      keep(id, on ? { ...draft, at: fitting(draft.at, thing.perDay) } : null);
      if (on && !settings.on && canRemind) void turnOn();
    },
    forget: (id: string) => keep(id, null),
  };
}

/** For a thing that has its days. The website says where reminders are. */
export function ThingReminder({ draft, reminder }: { draft: ItemDraft; reminder: ReturnType<typeof useThingReminder> }) {
  if (!draft.when) return null;
  const { draft: on, setDraft } = reminder;
  const at = on ? fitting(on.at, draft.perDay) : [];
  return (
    <View style={{ gap: space[2] }}>
      <SectionTitle flush>Reminder</SectionTitle>
      <Switch label="Remind me on those days" checked={!!on} onChange={(yes) => setDraft(yes ? { at: FIRST[draft.perDay]!, named: false } : null)} />
      {on ? (
        <>
          {at.map((time, i) => (
            <TimeRow key={i} label={at.length > 1 ? NTH[i]! : 'At'} value={time} onChange={(next) => next && setDraft({ ...on, at: at.map((t, x) => (x === i ? next : t)) })} />
          ))}
          <Switch label="Say its name" description="Anyone who sees your lock screen could read it" checked={on.named} onChange={(named) => setDraft({ ...on, named })} />
          <Text variant="caption" color="inkMuted">
            A phone can bring a reminder late, or not at all when it’s off, so don’t rely on this alone for anything that has to be on time.
          </Text>
        </>
      ) : null}
      {canRemind ? null : <PhoneOnly>Reminders come from the phone app, and not from this website. What you choose here is on your phone too.</PhoneOnly>}
    </View>
  );
}
