import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { OwnItem, OwnList } from '@/api/own';
import { Button } from '@/components/ui/Button';
import { GlideRow, useGlideSpot } from '@/components/glide/GlideRow';
import { Chip } from '@/components/ui/Chip';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { ariaChecked } from '@/components/web/aria';
import { Mover } from '@/features/routine/ui/ItemSheet';
import { ChipGroup, CountRow, SheetLead } from '@/features/shared/FormParts';
import { makeStyles, size as sizes } from '@/theme';
import { haptics } from '@/utils/haptics';
import { cleanName, EMPTY, iconLabel, ICONS, kindOf, LIST_NAME_MAX, PLACES, startingFor, type ItemDraft, type Starting } from '../logic';

/** A list as its sheet holds it. */
export interface ListDraft {
  /** null: being made. */
  id: string | null;
  name: string;
  icon: IconName;
  place: string | null;
  /** Making one: what is offered with it, and whether each comes along. */
  offered: { item: ItemDraft; on: boolean }[];
}

/** Choosing what a new list begins as. */
export function StartSheet({ visible, place, onChoose, onClose, onClosed }: { visible: boolean; place: string | null; onChoose: (s: Starting) => void; onClose: () => void; onClosed?: () => void }) {
  return (
    <Sheet visible={visible} title="Make a list" size="large" onClose={onClose} onClosed={onClosed}>
      <SheetLead>Begin with one of these and change anything in it, or begin with nothing.</SheetLead>
      <ListGroup>
        {[
          ...startingFor(place).map((s) => <ListRow key={s.id} icon={s.icon} title={s.title} subtitle={s.hint} onPress={() => visible && onChoose(s)} />),
          <ListRow key="empty" icon="plus" title="An empty list" tone="action" onPress={() => visible && onChoose({ ...EMPTY, place })} />,
        ]}
      </ListGroup>
    </Sheet>
  );
}

export interface ListSheetProps {
  visible: boolean;
  draft: ListDraft;
  onDraft: (d: ListDraft) => void;
  savedName: string;
  /** Another list has this name. */
  taken: boolean;
  /** Things of it that were put away. */
  away: readonly OwnItem[];
  onBring: (item: OwnItem) => void;
  onSave: () => void;
  onPutAway: () => void;
  onDelete: () => void;
  place?: { at: number; of: number };
  onMove?: (way: -1 | 1) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** A list's name, its icon and where it shows. */
export function ListSheet({ visible, draft, onDraft, savedName, taken, away, onBring, onSave, onPutAway, onDelete, place, onMove, onClose, onClosed }: ListSheetProps) {
  const styles = useStyles();
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (visible) setTried(false);
  }, [visible]);
  const editing = draft.id !== null;
  const set = (part: Partial<ListDraft>) => onDraft({ ...draft, ...part });
  const problem = !cleanName(draft.name) ? 'Give it a name' : taken ? 'You have a list with this name' : null;
  const once = (action: () => void) => () => {
    if (visible) action();
  };
  return (
    <Sheet
      visible={visible}
      title={editing ? savedName : draft.name.trim() || 'A new list'}
      size="large"
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={once(() => (problem ? setTried(true) : onSave()))}>
            {editing ? 'Save changes' : 'Make the list'}
          </Button>
          {editing ? (
            <>
              <Button variant="quiet" size="lg" block onPress={once(onPutAway)}>
                Put it away, and keep its days
              </Button>
              <Button variant="quiet" size="lg" block onPress={once(onDelete)}>
                Delete this list
              </Button>
            </>
          ) : null}
        </>
      }
    >
      <TextField label="What to call it" value={draft.name} onChangeText={(name) => set({ name })} placeholder="My list" maxLength={LIST_NAME_MAX} autoCapitalize="sentences" error={tried && problem ? problem : undefined} />

      {draft.offered.length ? (
        <View style={styles.group}>
          <SectionTitle flush>To begin with</SectionTitle>
          <View style={styles.chips} role="group" accessibilityLabel="To begin with">
            {draft.offered.map(({ item, on }, i) => (
              <Chip key={item.name} selected={on} onChange={(next) => set({ offered: draft.offered.map((o, x) => (x === i ? { ...o, on: next } : o)) })} accessibilityLabel={`${item.name}, ${kindOf(item.kind).label}`}>
                {item.name}
              </Chip>
            ))}
          </View>
          <Text variant="caption" color="inkMuted">
            Each can be changed or deleted, and you can add your own.
          </Text>
        </View>
      ) : null}

      <ChipGroup heading="Where it shows">
        <Chip selected={draft.place === null} onChange={() => set({ place: null })}>
          My lists only
        </Chip>
        {PLACES.map((p) => (
          <Chip key={p.id} selected={draft.place === p.id} onChange={() => set({ place: p.id })}>
            {p.label}
          </Chip>
        ))}
      </ChipGroup>
      <Text variant="caption" color="inkMuted">
        {draft.place === null ? 'You find it in Growth, under My lists.' : `It’s in My lists, and in ${PLACES.find((p) => p.id === draft.place)?.label} too.`}
      </Text>

      <View style={styles.group}>
        <SectionTitle flush>Its icon</SectionTitle>
        <GlideRow label="Its icon" style={styles.icons}>
          {ICONS.map((icon) => (
            <IconChoice key={icon} icon={icon} on={draft.icon === icon} onChoose={() => set({ icon })} />
          ))}
        </GlideRow>
      </View>

      {editing && place && place.of > 1 && onMove ? (
        <CountRow label="Its place among your lists" caption={`${place.at} of ${place.of}`}>
          <Mover onMove={onMove} up={place.at > 1} down={place.at < place.of} />
        </CountRow>
      ) : null}
      {away.length ? (
        <ListGroup title="Put away" footer="Press one to bring it back. Its days are still in Rhythm.">
          {away.map((i) => (
            <ListRow key={i.id} title={i.name} subtitle={kindOf(i.kind).label} onPress={() => visible && onBring(i)} accessibilityHint="Brings it back" />
          ))}
        </ListGroup>
      ) : null}
    </Sheet>
  );
}

export interface DeleteSheetProps {
  visible: boolean;
  name: string;
  /** How often anything in it was logged. */
  uses: number;
  what: 'list' | 'thing';
  onPutAway: () => void;
  onDelete: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** Deleting takes the days along, so it says how many there are, and what would keep them. */
export function DeleteSheet({ visible, name, uses, what, onPutAway, onDelete, onClose, onClosed }: DeleteSheetProps) {
  const logs = uses === 1 ? '1 log' : `${uses} logs`;
  return (
    <Sheet
      visible={visible}
      title={`Delete ${name}?`}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          {uses ? (
            <Button variant="primary" size="lg" block onPress={() => visible && onPutAway()}>
              Put it away instead
            </Button>
          ) : null}
          <Button variant="danger" size="lg" block onPress={() => visible && onDelete()}>
            {uses ? `Delete it and its ${logs}` : 'Delete it'}
          </Button>
          <Button variant="quiet" size="lg" block onPress={onClose}>
            Keep it
          </Button>
        </>
      }
    >
      <SheetLead>
        {uses
          ? `${logs} would go with it, from every day and from Rhythm, and can’t be brought back. Put away, it leaves your screens and its days stay.`
          : what === 'list'
            ? 'Nothing was logged in it, so nothing else goes with it.'
            : 'It was never logged, so nothing else goes with it.'}
      </SheetLead>
    </Sheet>
  );
}

export const draftOfStarting = (s: Starting, today: string): ListDraft => ({
  id: null,
  name: s.title,
  icon: s.icon,
  place: s.place,
  offered: s.items.map((item) => ({ on: true, item: item.when?.every ? { ...item, when: { ...item.when, every: { ...item.when.every, from: today } } } : item })),
});
export const draftOfList = (l: OwnList, icon: IconName): ListDraft => ({ id: l.id, name: l.name, icon, place: l.place, offered: [] });

/** One of the icons a list can have. */
function IconChoice({ icon, on, onChoose }: { icon: IconName; on: boolean; onChoose: () => void }) {
  const styles = useStyles();
  const spot = useGlideSpot(on, onChoose);
  const lit = spot.over || (on && !spot.passed);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={iconLabel(icon)}
      accessibilityState={{ checked: on }}
      {...ariaChecked(on)}
      onLayout={spot.onLayout}
      onPress={() =>
        spot.press(() => {
          if (!on) haptics.land();
          onChoose();
        })
      }
      style={[styles.icon, lit && styles.iconOn]}
    >
      <Icon name={icon} size={sizes.iconMd} color={lit ? 'accentInk' : 'inkMuted'} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[2], alignItems: 'stretch' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  icon: { width: t.size.targetMin, height: t.size.targetMin, borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors.line, backgroundColor: t.colors.surface, alignItems: 'center', justifyContent: 'center' },
  iconOn: { borderColor: t.colors.accent, backgroundColor: t.colors.accentSoft },
}));
