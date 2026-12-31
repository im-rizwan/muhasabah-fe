import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { PhoneOnly } from '@/components/ui/PhoneOnly';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { EDIT_PROFILE_HREF, goBackOr, SETTINGS_HREF } from '@/features/navigation';
import { TimeField } from '@/features/onboarding/TimeField';
import { useOwnLists } from '@/features/own/queries';
import { displayTime } from '@/features/prayer-times/time';
import type { RoutineItem } from '@/api/routine';
import { latestSpan } from '@/features/routine/credit';
import { byPart, isPaused } from '@/features/routine/logic';
import { useRoutine } from '@/features/routine/queries';
import { longDay, shiftDay, today } from '@/features/shared/dates';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';
import { suggest, type Habit } from '../fit';
import { habitReminders } from '../habits';
import { levelOf } from '../levels';
import { canRemind, openAlarms, openBattery, blockedKinds, openPhoneSettings, troubleOf, usePhoneStatus } from '../phone';
import { ownTimes, thingsToRemind } from '../own';
import { useReminderSettings } from '../settings';
import { mineEverywhere, namesOf, otherPhones, setHabitReminder, stayApart, theirsHere } from '../shared';
import { useShared } from '../useShared';
import { listed } from '../words';
import { HabitReminderSheet, reminderWords } from './HabitReminderPicker';
import { useElsewhere } from './useElsewhereNote';
import { KindSwitches } from './KindSwitches';
import { LevelPicker } from './LevelPicker';
import { DETAILS_OPTIONS, LOCK_SCREEN_OPTIONS } from './options';
import { SwitchRow } from './SwitchRow';
import { useTurnOn } from './useTurnOn';

const PAUSE_DAYS = 7;

/** Settings › Reminders: which come, when, and what they say. Everything takes effect at once. */
export function RemindersScreen() {
  const styles = useStyles();
  const { settings, change } = useReminderSettings();
  const { status, refresh } = usePhoneStatus();
  const { turnOn, asking } = useTurnOn(refresh);
  const routine = useRoutine();
  const lists = useOwnLists().data;
  const router = useRouter();
  const elsewhere = useElsewhere();
  const city = useAuthStore((s) => s.user?.city);
  const day = today();
  const [adjusting, setAdjusting] = useState(false);
  const userId = useReminderSettings((s) => s.userId);
  const shared = useShared();
  /** The habit whose reminder is open; it stays while its sheet closes. */
  const [opened, setOpened] = useState<{ item: RoutineItem; visible: boolean } | null>(null);

  const frame = (children: ReactNode) => (
    <SettingsScreen
      backLabel="Settings"
      onBack={() => goBackOr(SETTINGS_HREF)}
      title="Reminders"
      body={canRemind ? 'From one or two a day to company all day. None about what you’ve already logged, and you can answer without opening the app.' : 'What you choose here is on your phone too.'}
    >
      {children}
    </SettingsScreen>
  );

  // A website shows what the phones go by, once there is something
  const shown = canRemind ? settings.on : !!shared?.how;
  const trouble = settings.on ? troubleOf(status) : null;
  const paused = shown && settings.pausedUntil !== null && settings.pausedUntil > day;
  const habits = (routine.data ?? []).filter((i) => i.kind !== 'PRAYERS' && !i.archivedAt && !isPaused(i, day)).sort(byPart);

  const reminders = habitReminders(settings.habits);
  const others = otherPhones(shared);
  const ownAt = ownTimes(settings.own);
  const things = thingsToRemind(lists).filter((t) => ownAt[t.id]);

  return frame(
    <>
      {canRemind ? (
        <ListGroup>
          <SwitchRow
            label={others.length ? 'Reminders on this phone' : 'Reminders'}
            description={others.length ? `They also come on ${namesOf(others)}` : undefined}
            checked={settings.on}
            disabled={asking}
            onChange={(on) => (on ? void turnOn() : change({ on: false }))}
          />
        </ListGroup>
      ) : (
        <PhoneOnly icon="bell" title="Reminders come from the phone app">
          {`A website can’t remind you by itself. ${others.length ? `They come on ${namesOf(others)}, the way you set them here or there.` : 'Turn them on in Muhasabah on your phone, under Settings.'}`}
        </PhoneOnly>
      )}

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

      {elsewhere ? (
        <Notice icon="location" title="Are you travelling?" actionLabel="Change your place" onAction={() => router.push(EDIT_PROFILE_HREF)}>
          {`Your phone is in another time zone. Prayer times and reminders are still ${city ? `for ${city}` : 'for the place you gave'}.`}
        </Notice>
      ) : null}

      {!shown ? null : (
        <>
          {paused ? (
            <Notice icon="moon" title={`Paused until ${longDay(settings.pausedUntil!)}`} actionLabel="Turn back on" onAction={() => change({ pausedUntil: null })}>
              Nothing will come before then.
            </Notice>
          ) : null}

          <LevelPicker settings={settings} change={change} />

          {status?.onTheMinute === false && Object.values(settings.calls).some(Boolean) ? (
            <Notice icon="clock" title="Have them come to the minute" actionLabel="Open phone settings" onAction={openAlarms}>
              To save battery, your phone may hold a reminder for up to an hour. Allow “Alarms & reminders” for Muhasabah and it won’t.
            </Notice>
          ) : null}

          {adjusting || !levelOf(settings) ? (
            <KindSwitches settings={settings} change={change} />
          ) : (
            <Button block onPress={() => setAdjusting(true)}>
              Choose each kind yourself
            </Button>
          )}

          {settings.discreet ? null : (
            <View style={styles.section}>
              <SectionTitle>What a prayer’s question asks</SectionTitle>
              <RadioGroup label="What a prayer’s question asks" value={settings.details} onChange={(details) => change({ details })} options={DETAILS_OPTIONS} />
            </View>
          )}

          {habits.length ? (
            <ListGroup title="Your habits" footer="Each in the way that suits it. A time you choose comes even in quiet hours.">
              {habits.map((item) => {
                const habit = habitOf(item);
                const own = reminders[item.id] ?? null;
                const better = own === null && suggest(habit, settings.quiet)?.way === 'SPREAD';
                return <ListRow key={item.id} title={item.name} subtitle={`${reminderWords(own, habit, settings)}${better ? '. Through the day may suit it better' : ''}`} onPress={() => setOpened({ item, visible: true })} />;
              })}
            </ListGroup>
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

          {canRemind && shared?.how && userId && (others.length || settings.apart) ? (
            <ListGroup title="Your phones" footer="If you answer on one phone, the other only knows once you open Muhasabah there. Until then it may still ask.">
              <SwitchRow
                label="The same on all my phones"
                description={settings.apart ? 'Turn this on and this phone takes over how the others remind you' : 'A change on one is there on the others too'}
                checked={!settings.apart}
                onChange={(same) => (same ? theirsHere(userId, shared) : stayApart(userId))}
              />
              {settings.apart ? <ListRow title="Use this phone’s on all of them" tone="action" chevron={false} onPress={() => mineEverywhere(userId)} /> : null}
            </ListGroup>
          ) : null}

          {paused ? null : (
            <Button size="lg" block onPress={() => change({ pausedUntil: shiftDay(day, PAUSE_DAYS) })}>
              Pause all for a week
            </Button>
          )}
        </>
      )}

      <HabitReminderSheet
        key={opened?.item.id ?? 'none'}
        visible={!!opened?.visible}
        habit={opened ? habitOf(opened.item) : null}
        value={opened ? (reminders[opened.item.id] ?? null) : null}
        onSave={(next) => {
          if (userId && opened) setHabitReminder(userId, opened.item.id, next);
          setOpened(opened && { ...opened, visible: false });
        }}
        onClose={() => setOpened(opened && { ...opened, visible: false })}
      />
    </>
  );
}

function habitOf(item: RoutineItem): Habit {
  const { unit, target, word } = latestSpan(item);
  return { kind: item.kind, name: item.name, part: item.part, unit, target: unit === 'STEPS' ? 1 : target, ...(word ? { word } : null) };
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  words: { paddingHorizontal: t.space[1] },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  half: { flexGrow: 1, flexBasis: 130 },
}));
