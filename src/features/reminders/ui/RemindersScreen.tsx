import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { ListGroup } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Switch, type SwitchProps } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { goBackOr, SETTINGS_HREF } from '@/features/navigation';
import { TimeField } from '@/features/onboarding/TimeField';
import { useOwnLists } from '@/features/own/queries';
import { displayTime } from '@/features/prayer-times/time';
import { byPart, isPaused } from '@/features/routine/logic';
import { useRoutine } from '@/features/routine/queries';
import { longDay, shiftDay, today } from '@/features/shared/dates';
import { PRAYER_LABEL, SLOTS } from '@/features/today/prayers';
import { makeStyles } from '@/theme';
import { habitTimes } from '../habits';
<<<<<<< HEAD
import { canRemind, openBattery, blockedKinds, openPhoneSettings, troubleOf, usePhoneStatus } from '../phone';
=======
import { canRemind, openAlarms, openBattery, blockedKinds, openPhoneSettings, troubleOf, usePhoneStatus } from '../phone';
>>>>>>> feat/own-lists
import { ownTimes, thingsToRemind } from '../own';
import { useReminderSettings } from '../settings';
import { listed } from '../words';
import { ElsewhereNotice, useElsewhere } from './ElsewhereNotice';
import { LOCK_SCREEN_OPTIONS } from './options';
import { useTurnOn } from './useTurnOn';

/** Where a habit's own time starts from, when it is given one. */
const FIRST_TIME = '18:00';
const PAUSE_DAYS = 7;

/** Settings › Reminders: which come, when, and what they say. Everything takes effect at once. */
export function RemindersScreen() {
  const styles = useStyles();
  const { settings, change } = useReminderSettings();
  const { status, refresh } = usePhoneStatus();
  const { turnOn, asking } = useTurnOn(refresh);
  const routine = useRoutine();
  const lists = useOwnLists().data;
  const elsewhere = useElsewhere();
  const day = today();

  const frame = (children: ReactNode) => (
    <SettingsScreen
      backLabel="Settings"
      onBack={() => goBackOr(SETTINGS_HREF)}
      title="Reminders"
      body={canRemind ? 'One when a prayer begins, one after it, and one in the evening. None about what you’ve already logged, and you can answer without opening the app.' : undefined}
    >
      {children}
    </SettingsScreen>
  );

  if (!canRemind) {
    return frame(
      <Notice icon="bell" title="Reminders come from the phone app">
        A website can’t remind you by itself. Turn them on in Muhasabah on your phone, under Settings.
      </Notice>
    );
  }

  const trouble = settings.on ? troubleOf(status) : null;
  const paused = settings.on && settings.pausedUntil !== null && settings.pausedUntil > day;
  const habits = (routine.data ?? []).filter((i) => i.kind !== 'PRAYERS' && !i.archivedAt && !isPaused(i, day)).sort(byPart);

  const times = habitTimes(settings.habits);
  const ownAt = ownTimes(settings.own);
  const things = thingsToRemind(lists).filter((t) => ownAt[t.id]);

  function setHabit(id: string, at: string | null) {
    const { [id]: _was, ...rest } = times;
    change({ habits: at ? { ...rest, [id]: at } : rest });
  }

  return frame(
    <>
      <ListGroup>
        <SwitchRow label="Reminders" checked={settings.on} disabled={asking} onChange={(on) => (on ? void turnOn() : change({ on: false, pausedUntil: null }))} />
      </ListGroup>

      {trouble === 'blocked' ? (
        <Notice icon="bell" title="Your phone isn’t showing them" actionLabel="Open phone settings" onAction={openPhoneSettings}>
          Notifications are off for Muhasabah. Allow them and your reminders will come.
        </Notice>
      ) : trouble === 'some' ? (
        <Notice icon="bell" title="Your phone leaves some of them out" actionLabel="Open phone settings" onAction={openPhoneSettings}>
          {`${listed(blockedKinds(status))}: switched off in your phone’s notification settings.`}
        </Notice>
      ) : trouble === 'late' ? (
        <Notice icon="clock" title="Your phone is holding them back" actionLabel="Open app settings" onAction={openBattery}>
          Several came more than half an hour late, usually to save battery. Under Battery, choose Unrestricted for Muhasabah.
        </Notice>
      ) : null}

      {elsewhere ? <ElsewhereNotice /> : null}

      {!settings.on ? null : (
        <>
          {paused ? (
            <Notice icon="moon" title={`Paused until ${longDay(settings.pausedUntil!)}`} actionLabel="Turn back on" onAction={() => change({ pausedUntil: null })}>
              Nothing will come before then.
            </Notice>
          ) : null}

          <ListGroup title="When a prayer begins" footer="Quiet hours hold back the others, and never Fajr’s.">
            {SLOTS.map(({ slot }) => (
              <SwitchRow
                key={slot}
                label={`${PRAYER_LABEL[slot]} begins`}
                description={slot === 'FAJR' ? 'Comes at the start of its time, even in quiet hours' : undefined}
                checked={settings.calls[slot]}
                onChange={(on) => change({ calls: { ...settings.calls, [slot]: on } })}
              />
            ))}
          </ListGroup>

          {status?.onTheMinute === false && Object.values(settings.calls).some(Boolean) ? (
            <Notice icon="clock" title="Have them come to the minute" actionLabel="Open phone settings" onAction={openAlarms}>
              To save battery, your phone may hold a reminder for up to an hour. Allow “Alarms & reminders” for Muhasabah and it won’t.
            </Notice>
          ) : null}

          <ListGroup title="After each prayer" footer="Asks whether you’ve prayed. Fajr is asked about after sunrise, so the question never wakes you. “Not yet” brings one gentle reminder while there’s still time.">
            {SLOTS.map(({ slot }) => (
              <SwitchRow key={slot} label={PRAYER_LABEL[slot]} checked={settings.prayers[slot]} onChange={(on) => change({ prayers: { ...settings.prayers, [slot]: on } })} />
            ))}
          </ListGroup>

          <View style={styles.section}>
            <ListGroup title="In the evening">
              <SwitchRow label="Your evening" description="What’s left of your routine, or a kind word" checked={settings.evening.on} onChange={(on) => change({ evening: { ...settings.evening, on } })} />
            </ListGroup>
            {settings.evening.on ? <TimeField label="Evening time" value={settings.evening.at} onChange={(at) => change({ evening: { on: true, at } })} /> : null}
          </View>

          {habits.length ? (
            <View style={styles.section}>
              <SectionTitle>Habits at their own time</SectionTitle>
              <Text variant="caption" color="inkMuted" style={styles.words}>
                The others are gathered in the evening. A time you choose here comes even in quiet hours.
              </Text>
              <ListGroup>
                {habits.map((habit) => {
                  const at = times[habit.id];
                  return (
                    <SwitchRow key={habit.id} label={habit.name} checked={!!at} onChange={(on) => setHabit(habit.id, on ? FIRST_TIME : null)}>
                      {at ? <TimeField label={`${habit.name}, at`} value={at} onChange={(next) => setHabit(habit.id, next)} /> : null}
                    </SwitchRow>
                  );
                })}
              </ListGroup>
            </View>
          ) : null}

          {things.length ? (
            <ListGroup title="From your lists" footer="Their times are in each list, under the thing itself. They come even in quiet hours.">
              {things.map((thing) => (
                <SwitchRow
                  key={thing.id}
                  label={thing.name}
                  description={[...ownAt[thing.id]!.at].slice(0, thing.perDay).sort().map((at) => displayTime(at)).join(', ')}
                  checked
                  onChange={() => {
                    const { [thing.id]: _off, ...rest } = ownAt;
                    change({ own: rest });
                  }}
                />
              ))}
            </ListGroup>
          ) : null}

          <View style={styles.section}>
            <SectionTitle>Quiet hours</SectionTitle>
            <View style={styles.pair}>
              <View style={styles.half}>
                <TimeField label="From" value={settings.quiet.from} onChange={(from) => change({ quiet: { ...settings.quiet, from } })} />
              </View>
              <View style={styles.half}>
                <TimeField label="Until" value={settings.quiet.to} onChange={(to) => change({ quiet: { ...settings.quiet, to } })} />
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <SectionTitle>What a reminder says</SectionTitle>
            <RadioGroup label="What a reminder says" value={settings.discreet ? 'discreet' : 'full'} onChange={(v) => change({ discreet: v === 'discreet' })} options={LOCK_SCREEN_OPTIONS} />
          </View>

          {paused ? null : (
            <Button size="lg" block onPress={() => change({ pausedUntil: shiftDay(day, PAUSE_DAYS) })}>
              Pause all for a week
            </Button>
          )}
        </>
      )}
    </>
  );
}

/** A Switch as a row of a ListGroup, with what it opens under it. `divider` is the group's. */
function SwitchRow({ divider, children, ...props }: SwitchProps & { divider?: boolean; children?: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={[styles.row, divider && styles.divider]}>
      <Switch {...props} style={styles.switch} />
      {children ? <View style={styles.under}>{children}</View> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  words: { paddingHorizontal: t.space[1] },
  under: { paddingBottom: t.space[3] },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  half: { flexGrow: 1, flexBasis: 130 },
  row: { paddingHorizontal: t.space[4], paddingVertical: t.space[1] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  switch: { maxWidth: '100%' },
}));
