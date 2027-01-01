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
import { latestSpan } from '../credit';
import { cleanName } from '../draft';
import { ICON_OF } from '../logic';
import { byPlace } from '../order';
import { moveSwitch, removeVersion, renameVersion, switchOn } from '../mutations';
import { useCalendar } from '../queries';
import { ROUTINE_HREF } from '../routes';
import { inVersionWords, itemIn, nextOf, versionOn, whenOn, without } from '../versions';
import { shortDay } from '../words';
import { SwitchSheets, type Dates } from './SwitchSheets';
import { useRoutineSheets } from './useRoutineSheets';
import { NameSheet } from './VersionsGroup';

const back = () => goBackOr(ROUTINE_HREF);

/** /plan/version/<id>: one version of the routine: when it's on, and what is different in it. */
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
  const other = versionOn(sheets.calendar, day);
  /** Another was turned on over it. */
  const covered = begun && !!other && other.version.id !== version.id;
  /** What there is once it's off: another version that is on then, or the usual. */
  const instead = row && begun && !covered ? without(sheets.calendar, row, day) : null;
  const items = [...sheets.items].sort(byPlace).filter((i) => !i.archivedAt);
  const usual = items.filter((i) => !i.onlyIn && latestSpan(i).endDate === null);
  const only = items.filter((i) => itemIn(version, i.id)?.only);
  const different = usual.filter((i) => itemIn(version, i.id));
  const same = usual.filter((i) => !itemIn(version, i.id));
  const note = !begun && other && other.version.id !== version.id ? `${other.version.name} is on now. Only one of these is on at a time.` : 'Press one to give it another size or other days, or to leave it out.';
  const rows = (list: RoutineItem[]) =>
    list.map((i) =>
      i.kind === 'PRAYERS' ? (
        <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle="Always the same" />
      ) : (
        <ListRow key={i.id} icon={ICON_OF[i.kind]} title={i.name} subtitle={inVersionWords(i, version)} chevron onPress={() => sheets.editIn(i, version)} />
      )
    );

  function save(dates: Dates) {
    if (row) {
      moveM.mutate({ id: resolve(row.id), ...(begun ? null : { startDate: dates.startDate }), endDate: dates.endDate }, { toast: { message: `${version.name} is on until ${shortDay(dates.endDate, day)}`, offline: 'Its days are saved' } });
      return;
    }
    const then = versionOn(sheets.calendar, shiftDay(dates.endDate, 1))?.version.name ?? 'Your everyday routine';
    const message = dates.startDate === day ? `${version.name} is on. ${then} is back after ${shortDay(dates.endDate, day)}` : `${version.name} turns on ${shortDay(dates.startDate, day)}`;
    switchM.mutate({ versionId: resolve(version.id), ...dates }, { toast: { message, offline: message } });
  }

  /** Off from today, or never on when it hasn't begun. */
  function turnOff() {
    if (!row) return;
    const message = covered ? `${version.name} is off` : !begun ? `${version.name} won’t turn on` : instead ? `${instead} is back` : 'Your everyday routine is back';
    moveM.mutate({ id: resolve(row.id), endDate: shiftDay(begun ? day : row.startDate, -1) }, { toast: { message, offline: message } });
  }

  function remove() {
    flow.close();
    back();
    removeM.mutate({ id: resolve(version.id), from: day }, { toast: null });
    toast.show({ message: `${version.name} is removed. The days it was on stay as they were`, icon: 'check' });
  }

  return (
    <>
      <SettingsScreen backLabel="Plan" onBack={back} title={version.name} body="It takes over on its days, then your everyday routine is back. Change only what should be different.">
        {row ? (
          <ListGroup title="When it’s on">
            <ListRow icon="clock" title={whenOn(sheets.calendar!, row, day)} subtitle="Change its days" chevron onPress={() => flow.show('dates')} />
            <ListRow icon="today" title={covered ? 'Turn it off' : !begun ? 'Don’t turn it on' : instead ? `Go back to ${instead} now` : 'Go back to my everyday routine now'} tone="action" onPress={turnOff} />
          </ListGroup>
        ) : (
          <View>
            <Button variant="primary" size="lg" block onPress={() => flow.show('dates')}>
              Choose its days
            </Button>
          </View>
        )}

        {different.length ? <ListGroup title={`Different in ${version.name}`}>{rows(different)}</ListGroup> : null}

        <ListGroup title={`Only in ${version.name}`}>
          {[
            ...rows(only),
            <ListRow key="add" icon="plus" title="Add something" subtitle={only.length ? undefined : version.kind === 'RAMADAN' ? 'Tarawih, the fast, a khatm' : 'It’s asked only while this is on'} tone="action" onPress={() => sheets.add(version)} />,
          ]}
        </ListGroup>

        {same.length ? (
          <ListGroup title="As usual" footer={note}>
            {rows(same)}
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

      <SwitchSheets flow={flow} name={version.name} kind={version.kind} row={row} calendar={sheets.calendar} onSave={save} />
      <NameSheet
        visible={flow.is('rename')}
        title="Change its name"
        action="Save"
        name={name}
        onName={setName}
        tried={tried}
        onSave={() => {
          const next = cleanName(name);
          if (!next) return setTried(true);
          flow.close();
          if (next !== version.name) renameM.mutate({ id: resolve(version.id), name: next }, { toast: null });
        }}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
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
        <SheetLead>{begun && !covered ? `${instead ?? 'Your everyday routine'} is back from today. The days it was on stay as they were.` : 'The days it was on stay as they were.'}</SheetLead>
      </Sheet>
      {sheets.sheets}
    </>
  );
}
