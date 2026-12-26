import { useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import type { RoutineCalendar, VersionKind } from '@/api/routine';
import { SheetLead } from '@/features/shared/FormParts';
import { today } from '@/features/shared/dates';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { useOfflineMutation } from '@/sync';
import { size as sizes, space } from '@/theme';
import { useAuthStore } from '@/store/auth';
import { cleanName } from '../draft';
import { createVersion, switchOn } from '../mutations';
import { EXCUSED_HREF, versionHref } from '../routes';
import { excusedWords, iconOf, nextOf, VERSION_KINDS, whenOn, type VersionInfo } from '../versions';
import { shortDay } from '../words';
import { SwitchSheets, type Dates, type DateSheet } from './SwitchSheets';

export const VERSION_NAME_MAX = 40;

/**
 * Plan › Routine: what takes the routine over for a while. Each has a page of
 * its own. Making one asks what for, then which days, and opens its page to
 * say what is different.
 */
export function useForAWhile(calendar: RoutineCalendar | undefined) {
  const day = today();
  const flow = useSheetFlow<'kind' | 'name' | DateSheet>();
  const [name, setName] = useState('');
  const [tried, setTried] = useState(false);
  const [making, setMaking] = useState<{ kind: VersionKind; name: string; dates?: Dates }>({ kind: 'OWN', name: '' });
  /** What was made last: a second press as its sheet closes makes nothing more. */
  const made = useRef<object | null>(null);
  const createM = useOfflineMutation(createVersion);
  const switchM = useOfflineMutation(switchOn);
  const female = useAuthStore((s) => s.user?.sex === 'FEMALE');
  // Shown first to whom it was made for; for anyone else it is one press further, never closed
  const showExcused = female || !!calendar?.excused.length;
  const has = (k: VersionInfo) => !!calendar?.versions.some((v) => (k.kind === 'OWN' ? v.name === k.name : v.kind === k.kind));

  function choose(info: VersionInfo) {
    if (info.id === 'own') {
      setName('');
      setTried(false);
      return flow.swap('name');
    }
    setMaking({ kind: info.kind, name: info.name, dates: info.kind === 'RAMADAN' ? undefined : info.dates?.(day) });
    flow.swap('dates');
  }

  function named() {
    const called = cleanName(name);
    if (!called) return setTried(true);
    setMaking({ kind: 'OWN', name: called });
    flow.swap('dates');
  }

  function make(dates: Dates) {
    if (made.current === making) return;
    made.current = making;
    const { clientId } = createM.mutate({ kind: making.kind, name: making.name, createdAt: new Date().toISOString() }, { toast: null });
    const message = dates.startDate === day ? `${making.name} is on until ${shortDay(dates.endDate, day)}` : `${making.name} starts on ${shortDay(dates.startDate, day)}`;
    switchM.mutate({ versionId: clientId, ...dates }, { toast: { message, offline: message } });
    router.push(versionHref(clientId));
  }

  const group = calendar ? (
    <View style={{ gap: space[2] }}>
      <KindTitle title="For a while" about="Takes over on the days you choose, then your everyday routine is back." />
      <ListGroup>
        {[
          ...calendar.versions.map((v) => (
            <ListRow
              key={v.id}
              lead={<Icon name={iconOf(v.kind)} size={sizes.iconSm} color="dawn" />}
              title={v.name}
              subtitle={[whenOn(calendar, nextOf(calendar, v.id, day), day), v.items.length ? `${v.items.length} ${v.items.length === 1 ? 'thing' : 'things'} different` : null].filter(Boolean).join(' · ')}
              chevron
              onPress={() => router.push(versionHref(v.id))}
            />
          )),
          ...(showExcused ? [<ListRow key="excused" lead={<Icon name="sleep" size={sizes.iconSm} color="dawn" />} title="Excused days" subtitle={excusedWords(calendar, day)} chevron onPress={() => router.push(EXCUSED_HREF)} />] : []),
          <ListRow key="add" icon="plus" title="Plan something for a while" subtitle={calendar.versions.length ? undefined : 'Ramadan, a trip, exams, a hard week'} tone="action" onPress={() => flow.show('kind')} />,
        ]}
      </ListGroup>
    </View>
  ) : null;

  const sheets = (
    <>
      <Sheet visible={flow.is('kind')} title="What is it for?" onClose={flow.close} onClosed={flow.onClosed}>
        <SheetLead>It starts the same as your everyday routine. Choose its days first, then what should be different.</SheetLead>
        <ListGroup>
          {[
            ...VERSION_KINDS.filter((k) => !has(k)).map((k) => (
              <ListRow key={k.id} icon={k.icon} title={k.name} subtitle={k.dates ? datesWords(k.dates(day), day) : k.hint} onPress={() => flow.is('kind') && choose(k)} />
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
      <NameSheet visible={flow.is('name')} title="What is it for?" action="Next, its days" name={name} onName={setName} tried={tried} onSave={named} onClose={flow.close} onClosed={flow.onClosed} />
      <SwitchSheets flow={flow} name={making.name} kind={making.kind} row={null} calendar={calendar} suggested={making.dates} onSave={make} />
    </>
  );

  return { group, sheets, plan: () => flow.show('kind') };
}

/** "8 February to 9 March", for the days something is suggested for. */
const datesWords = ({ startDate, endDate }: Dates, day: string) => (startDate <= day ? `Now, until ${shortDay(endDate, day)}` : `${shortDay(startDate, day)} to ${shortDay(endDate, day)}`);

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

/** What something for a while is called. */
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
