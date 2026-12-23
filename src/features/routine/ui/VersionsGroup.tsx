import { useState } from 'react';
import { router } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import type { RoutineCalendar, VersionKind } from '@/api/routine';
import { SheetLead } from '@/features/shared/FormParts';
import { today } from '@/features/shared/dates';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { useOfflineMutation } from '@/sync';
import { useAuthStore } from '@/store/auth';
import { cleanName } from '../draft';
import { createVersion } from '../mutations';
import { EXCUSED_HREF, versionHref } from '../routes';
import { excusedWords, iconOf, nextOf, VERSION_KINDS, versionOn, whenOn } from '../versions';

export const VERSION_NAME_MAX = 40;

/**
 * Plan › Routine: how the routine is when life is different. Each version has
 * a page of its own; a new one is made here and opens there.
 */
export function VersionsGroup({ calendar }: { calendar: RoutineCalendar }) {
  const day = today();
  const flow = useSheetFlow<'kind' | 'name'>();
  const [name, setName] = useState('');
  const [tried, setTried] = useState(false);
  const createM = useOfflineMutation(createVersion);
  const female = useAuthStore((s) => s.user?.sex === 'FEMALE');
  // Shown first to whom it was made for; for anyone else it is one press further, never closed
  const showExcused = female || calendar.excused.length > 0;
  const has = (kind: VersionKind) => kind !== 'OWN' && calendar.versions.some((v) => v.kind === kind);

  function make(kind: VersionKind, called: string) {
    flow.close();
    const { clientId } = createM.mutate({ kind, name: called, createdAt: new Date().toISOString() }, { toast: null });
    router.push(versionHref(clientId));
  }

  return (
    <>
      <ListGroup title="When life is different" footer="Your routine at other sizes, for the days you choose. Then it goes back to your usual by itself.">
        {[
          ...calendar.versions.map((v) => <ListRow key={v.id} icon={iconOf(v.kind)} title={v.name} subtitle={whenOn(nextOf(calendar, v.id, day), day, versionOn(calendar, day))} chevron onPress={() => router.push(versionHref(v.id))} />),
          ...(showExcused ? [<ListRow key="excused" icon="sleep" title="Excused days" subtitle={excusedWords(calendar, day)} chevron onPress={() => router.push(EXCUSED_HREF)} />] : []),
          <ListRow key="add" icon="plus" title={calendar.versions.length ? 'Add another version' : 'Add a version'} subtitle={calendar.versions.length ? undefined : 'Ramadan, travel, a hard week'} tone="action" onPress={() => flow.show('kind')} />,
        ]}
      </ListGroup>

      <Sheet visible={flow.is('kind')} title="A version for" onClose={flow.close} onClosed={flow.onClosed}>
        <SheetLead>It starts the same as your usual routine. You change only what should be different.</SheetLead>
        <ListGroup>
          {[
            ...VERSION_KINDS.filter((k) => !has(k.kind)).map((k) => (
              <ListRow
                key={k.kind}
                icon={k.icon}
                title={k.name}
                subtitle={k.hint}
                onPress={() => {
                  if (k.kind !== 'OWN') return make(k.kind, k.name);
                  setName('');
                  setTried(false);
                  flow.swap('name');
                }}
              />
            )),
            ...(showExcused
              ? []
              : [
                  <ListRow
                    key="excused"
                    icon="sleep"
                    title="Excused days"
                    subtitle="Days nothing is asked on"
                    onPress={() => {
                      flow.close();
                      router.push(EXCUSED_HREF);
                    }}
                  />,
                ]),
          ]}
        </ListGroup>
      </Sheet>

      <NameSheet
        visible={flow.is('name')}
        title="A version of your own"
        action="Add it"
        name={name}
        onName={setName}
        tried={tried}
        onSave={() => (cleanName(name) ? make('OWN', cleanName(name)) : setTried(true))}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
    </>
  );
}

export interface NameSheetProps {
  visible: boolean;
  title: string;
  action: string;
  name: string;
  onName: (name: string) => void;
  tried: boolean;
  onSave: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** What a version is called. */
export function NameSheet({ visible, title, action, name, onName, tried, onSave, onClose, onClosed }: NameSheetProps) {
  return (
    <Sheet
      visible={visible}
      title={title}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <Button variant="primary" size="lg" block onPress={() => visible && onSave()}>
          {action}
        </Button>
      }
    >
      <TextField
        label="What to call it"
        value={name}
        onChangeText={onName}
        placeholder="Exams"
        maxLength={VERSION_NAME_MAX}
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={() => visible && onSave()}
        error={tried && !cleanName(name) ? 'Give it a name' : undefined}
      />
    </Sheet>
  );
}
