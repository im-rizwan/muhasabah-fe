import { useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import type { RoutineCalendar, RoutineItem, RoutineSwitch, RoutineVersion } from '@/api/routine';
import { ChipGroup, SheetCaption, SheetLead } from '@/features/shared/FormParts';
import { today } from '@/features/shared/dates';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { useOfflineMutation } from '@/sync';
import { size as sizes, space } from '@/theme';
import { useAuthStore } from '@/store/auth';
import { cleanName } from '../draft';
import { createVersion, switchOn } from '../mutations';
import { EXCUSED_HREF, versionHref } from '../routes';
import { excusedWords, IDEAS, iconOf, nextOf, whenOn, type Idea } from '../versions';
import { shortDay } from '../words';

export const VERSION_NAME_MAX = 40;

/** What is in one of them, as far as it still is in the routine at all. */
export const thingsIn = (version: RoutineVersion, items: readonly RoutineItem[]): RoutineItem[] =>
  items.filter((i) => !i.archivedAt && version.items.some((x) => x.itemId === i.id && x.plan));

/**
 * Plan › Routine: the routines beside the main one. Each has a page of its
 * own. Making one asks for a name only: it is on from today, and its page
 * opens to put things in it and to choose its days.
 */
export function useOthers(calendar: RoutineCalendar | undefined, items: readonly RoutineItem[]) {
  const day = today();
  const flow = useSheetFlow<'make'>();
  const [name, setName] = useState('');
  const [tried, setTried] = useState(false);
  /** What was made last: a second press as its sheet closes makes nothing more. */
  const made = useRef<string | null>(null);
  const createM = useOfflineMutation(createVersion);
  const switchM = useOfflineMutation(switchOn);
  const female = useAuthStore((s) => s.user?.sex === 'FEMALE');
  // Shown first to whom it was made for; for anyone else it is one press further, never closed
  const showExcused = female || !!calendar?.excused.length;
  const called = cleanName(name);
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const taken = (n: string) => !!calendar?.versions.some((v) => same(v.name, n));
  const ideas = IDEAS.filter((k) => !taken(k.name) && !(k.kind === 'RAMADAN' && calendar?.versions.some((v) => v.kind === 'RAMADAN')));
  const idea: Idea | undefined = ideas.find((k) => same(k.name, called));
  const dates = idea?.dates?.(day);
  const problem = !called ? 'Give it a name' : taken(called) ? 'You have one with this name' : null;

  function plan() {
    setName('');
    setTried(false);
    made.current = null;
    flow.show('make');
  }

  function make() {
    if (problem) return setTried(true);
    if (made.current === called) return;
    made.current = called;
    flow.close();
    const { clientId } = createM.mutate({ kind: idea?.kind ?? 'OWN', name: idea?.name ?? called, createdAt: new Date().toISOString() }, { toast: null });
    const row = dates ?? { startDate: day, endDate: null };
    const message = row.startDate > day ? `${called} starts on ${shortDay(row.startDate, day)}` : `${called} is on, beside your main routine`;
    switchM.mutate({ versionId: clientId, ...row }, { toast: { message, offline: message } });
    router.push(versionHref(clientId));
  }

  const excusedRow = calendar ? (
    <ListRow
      key="excused"
      lead={<Icon name="sleep" size={sizes.iconSm} color="dawn" />}
      title="Excused days"
      subtitle={showExcused ? excusedWords(calendar, day) : 'Days nothing is asked on'}
      chevron
      onPress={() => {
        flow.close();
        router.push(EXCUSED_HREF);
      }}
    />
  ) : null;

  // Those that are on come first, then those with days ahead
  const rank = (row: RoutineSwitch | null) => (!row ? 2 : row.startDate > day ? 1 : 0);
  const listed = (calendar?.versions ?? []).map((v) => ({ v, row: nextOf(calendar!, v.id, day) })).sort((a, b) => rank(a.row) - rank(b.row));

  const group = calendar ? (
    <>
      <View style={{ gap: space[2] }}>
        <KindTitle title="Other routines" about="They’re on beside your main one, as many as you like." />
        <ListGroup>
          {[
            ...listed.map(({ v, row }) => {
              const n = thingsIn(v, items).length;
              return (
                <ListRow
                  key={v.id}
                  lead={<Icon name={iconOf(v.kind)} size={sizes.iconSm} color={row && row.startDate <= day ? 'accent' : 'inkMuted'} />}
                  title={v.name}
                  subtitle={`${whenOn(row, day)} · ${n ? `${n} ${n === 1 ? 'thing' : 'things'}` : 'nothing in it yet'}`}
                  chevron
                  onPress={() => router.push(versionHref(v.id))}
                />
              );
            }),
            <ListRow key="add" icon="plus" title="Make another routine" subtitle={calendar.versions.length ? undefined : 'Skin care, Tahajjud, exams, Ramadan'} tone="action" onPress={plan} />,
          ]}
        </ListGroup>
      </View>
      {showExcused ? <ListGroup>{excusedRow}</ListGroup> : null}
    </>
  ) : null;

  const sheets = (
    <Sheet
      visible={flow.is('make')}
      title="Another routine"
      onClose={flow.close}
      onClosed={flow.onClosed}
      actions={
        <Button variant="primary" size="lg" block onPress={() => flow.is('make') && make()}>
          Make it
        </Button>
      }
    >
      <SheetLead>It’s on beside your main routine, which stays as it is. Next you choose what’s in it, and its days if it has any.</SheetLead>
      <NameField name={name} onName={setName} error={tried ? problem : null} onDone={() => flow.is('make') && make()} />
      {ideas.length ? (
        <ChipGroup heading="Or one of these">
          {ideas.map((k) => (
            <Chip key={k.id} selected={same(k.name, called)} onChange={(on) => setName(on ? k.name : '')}>
              {k.name}
            </Chip>
          ))}
        </ChipGroup>
      ) : null}
      {dates ? <SheetCaption>{`${dates.startDate > day ? `From ${shortDay(dates.startDate, day)}` : 'From today'} to ${shortDay(dates.endDate, day)}, by a calculated calendar. You can change its days.`}</SheetCaption> : null}
      {showExcused || !excusedRow ? null : <ListGroup>{excusedRow}</ListGroup>}
    </Sheet>
  );

  return { group, sheets, plan };
}

/** One of the two kinds of routine: its name, and what it does in a line. */
export function KindTitle({ title, about, note }: { title: string; about: string; note?: string }) {
  return (
    <View>
      <SectionTitle note={note}>{title}</SectionTitle>
      <Text variant="caption" color="inkMuted" style={{ paddingHorizontal: space[1] }}>
        {about}
      </Text>
    </View>
  );
}

/** What another routine is called. */
export function NameField({ name, onName, error, onDone }: { name: string; onName: (name: string) => void; error: string | null; onDone: () => void }) {
  return (
    <TextField label="What to call it" value={name} onChangeText={onName} placeholder="Evening walk" maxLength={VERSION_NAME_MAX} autoCapitalize="sentences" returnKeyType="done" onSubmitEditing={onDone} error={error ?? undefined} />
  );
}
