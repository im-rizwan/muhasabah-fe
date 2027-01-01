import { useState } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Sheet } from '@/components/ui/Sheet';
import { toast } from '@/components/ui/Toast';
import type { RoutineItem, RoutineVersion } from '@/api/routine';
import { goBackOr } from '@/features/navigation';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { SheetLead } from '@/features/shared/FormParts';
import { shiftDay, today } from '@/features/shared/dates';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { useDaySummary } from '@/features/today/queries';
import { useOfflineMutation } from '@/sync';
import { space } from '@/theme';
import { latestSpan } from '../credit';
import { cleanName } from '../draft';
import { ICON_OF, planWords } from '../logic';
import { byPlace } from '../order';
import { moveSwitch, removeVersion, renameVersion, switchOn } from '../mutations';
import { useCalendar } from '../queries';
import { ROUTINE_HREF } from '../routes';
import { addsTo, homesOf, inVersionWords, itemIn, nextOf, whenOn } from '../versions';
import { shortDay } from '../words';
import { firstDates, SwitchSheets, type Dates } from './SwitchSheets';
import { useRoutineSheets } from './useRoutineSheets';
import { NameField } from './VersionsGroup';

const back = () => goBackOr(ROUTINE_HREF);

/** /plan/version/<id>: one of the routines beside the main one: when it's on, and what is in it. */
export function VersionScreen({ id }: { id: string }) {
  const resolve = useServerIds();
  const calendar = useCalendar();
  const { pending, error } = sectionLoad([calendar]);
  const showSkeleton = useDelayed(pending);
  const version = calendar.data?.versions.find((v) => resolve(v.id) === resolve(id));
  if (version) return <Version version={version} />;
  return (
    <SettingsScreen backLabel="Plan" onBack={back} title={pending || error ? '' : 'It isn’t here'}>
      {error ? (
        <LoadError what="this routine" error={error} onRetry={() => retryLoad([calendar])} />
      ) : pending ? (
        showSkeleton ? <SectionSkeleton rows={5} /> : null
      ) : (
        <EmptyState icon="today" title="It isn’t in your plan any more">
          The days it was on are still as they were.
        </EmptyState>
      )}
    </SettingsScreen>
  );
}

function Version({ version }: { version: RoutineVersion }) {
  const day = today();
  const resolve = useServerIds();
  const summary = useDaySummary(day);
  const sheets = useRoutineSheets(day, summary.data);
  const flow = useSheetFlow<'dates' | 'first' | 'last' | 'rename' | 'remove'>();
  const [name, setName] = useState('');
  const [tried, setTried] = useState(false);
  const switchM = useOfflineMutation(switchOn);
  const moveM = useOfflineMutation(moveSwitch);
  const renameM = useOfflineMutation(renameVersion);
  const removeM = useOfflineMutation(removeVersion);

  const row = sheets.calendar ? nextOf(sheets.calendar, version.id, day) : null;
  const begun = !!row && row.startDate <= day;
  const items = [...sheets.items].sort(byPlace).filter((i) => !i.archivedAt && itemIn(version, i.id));
  const only = items.filter((i) => i.onlyIn);
  // Of the main routine: what asks for more here, and what was less or left out while this one still took its place
  const more = items.filter((i) => !i.onlyIn && latestSpan(i).endDate === null && addsTo(i, itemIn(version, i.id)!.plan));
  const before = items.filter((i) => !i.onlyIn && !more.includes(i));
  const words = (i: RoutineItem) => {
    const others = homesOf(sheets.calendar, i).filter((v) => v.id !== version.id);
    return [inVersionWords(i, version), others.length ? `Also in ${others.map((v) => v.name).join(', ')}` : null].filter(Boolean).join(' · ');
  };

  function save(dates: Dates) {
    const until = dates.endDate === null ? `${version.name} is on until you turn it off` : `${version.name} is on until ${shortDay(dates.endDate, day)}`;
    const message = dates.startDate > day ? `${version.name} starts on ${shortDay(dates.startDate, day)}` : until;
    if (row) moveM.mutate({ id: resolve(row.id), ...(begun ? null : { startDate: dates.startDate }), endDate: dates.endDate }, { toast: { message, offline: 'Its days are saved' } });
    else switchM.mutate({ versionId: resolve(version.id), ...dates }, { toast: { message, offline: message } });
  }

  /** Off from today, or never on when it hasn't begun. */
  function turnOff() {
    if (!row) return;
    const id = resolve(row.id);
    const message = begun ? `${version.name} is off. What’s in it is kept` : `${version.name} won’t turn on`;
    moveM.mutate({ id, endDate: shiftDay(begun ? day : row.startDate, -1) }, { toast: { message, offline: message } });
  }

  function remove() {
    flow.close();
    back();
    removeM.mutate({ id: resolve(version.id), from: day }, { toast: null });
    toast.show({ message: `${version.name} is removed. The days it was on stay as they were`, icon: 'check' });
  }

  return (
    <>
      <SettingsScreen backLabel="Plan" onBack={back} title={version.name} body="It’s on beside your main routine, which stays as it is.">
        {row ? (
          <ListGroup title="When it’s on">
            <ListRow icon="clock" title={whenOn(row, day)} subtitle={row.endDate === null ? 'Until you turn it off. Press to give it a last day' : 'Change its days'} chevron onPress={() => flow.show('dates')} />
            <ListRow icon="today" title={begun ? 'Turn it off' : 'Don’t turn it on'} tone="action" onPress={turnOff} />
          </ListGroup>
        ) : (
          <View style={{ gap: space[2] }}>
            <Button variant="primary" size="lg" block onPress={() => save(firstDates(version.kind, day))}>
              Turn it on
            </Button>
            <Button variant="quiet" size="lg" block onPress={() => flow.show('dates')}>
              Choose its days
            </Button>
          </View>
        )}

        <ListGroup title={`In ${version.name}`} footer={only.length && row && begun ? 'On Today these stand under its name.' : undefined}>
          {[
            ...only.map((i) => <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={words(i)} chevron onPress={() => sheets.editIn(i, version)} />),
            <ListRow key="add" icon="plus" title="Add something" subtitle={only.length ? undefined : version.kind === 'RAMADAN' ? 'Tarawih, the fast, a khatm' : 'It’s asked while this routine is on'} tone="action" onPress={() => sheets.add(version)} />,
          ]}
        </ListGroup>

        {more.length ? (
          <ListGroup title="More than in your main routine" footer="Each shows once on Today, at the larger size while this is on.">
            {more.map((i) => (
              <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={inVersionWords(i, version)} chevron onPress={() => sheets.editIn(i, version)} />
            ))}
          </ListGroup>
        ) : null}

        {before.length ? (
          <ListGroup title="From before" footer="Your main routine is always on now, so nothing here makes it smaller. Press one to take it out.">
            {before.map((i) => (
              <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={`${itemIn(version, i.id)!.plan ? inVersionWords(i, version) : 'Was left out'} · Now ${planWords(i)}`} chevron onPress={() => sheets.editIn(i, version)} />
            ))}
          </ListGroup>
        ) : null}

        <ListGroup>
          <ListRow
            icon="edit"
            title="Change its name"
            onPress={() => {
              setName(version.name);
              setTried(false);
              flow.show('rename');
            }}
          />
          <ListRow title="Remove it from my plan" tone="danger" onPress={() => flow.show('remove')} />
        </ListGroup>
      </SettingsScreen>

      <SwitchSheets flow={flow} name={version.name} kind={version.kind} row={row} onSave={save} />
      <Sheet
        visible={flow.is('rename')}
        title="Change its name"
        onClose={flow.close}
        onClosed={flow.onClosed}
        actions={
          <Button variant="primary" size="lg" block onPress={() => flow.is('rename') && rename()}>
            Save
          </Button>
        }
      >
        <NameField name={name} onName={setName} error={tried && !cleanName(name) ? 'Give it a name' : null} onDone={() => flow.is('rename') && rename()} />
      </Sheet>
      <Sheet
        visible={flow.is('remove')}
        title={`Remove ${version.name}?`}
        onClose={flow.close}
        onClosed={flow.onClosed}
        actions={
          <>
            <Button variant="danger" size="lg" block onPress={() => flow.is('remove') && remove()}>
              Remove it
            </Button>
            <Button variant="quiet" size="lg" block onPress={flow.close}>
              Keep it
            </Button>
          </>
        }
      >
        <SheetLead>What is only in it goes with it. Your main routine stays, and so do the days it was on.</SheetLead>
      </Sheet>
      {sheets.sheets}
    </>
  );

  function rename() {
    const next = cleanName(name);
    if (!next) return setTried(true);
    flow.close();
    if (next !== version.name) renameM.mutate({ id: resolve(version.id), name: next }, { toast: null });
  }
}
