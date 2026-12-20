import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { DailyPrayerLog, PrayerStatusName } from '@/api/tracking-prayers';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import type { PrayerStatus } from '@/components/ui/PrayerLog';
import { RadioGroup, type RadioOption } from '@/components/ui/RadioGroup';
import { Rating } from '@/components/ui/Rating';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { isReachable, useOfflineMutation } from '@/sync';
import { makeStyles } from '@/theme';
import {
  addPrayerLocation,
  clearDailyPrayer,
  logDailyPrayer,
  noteChangeOf,
  sameName,
  updateDailyPrayer,
  type LogPlace,
  type LogPrayerVars,
  type UpdatePrayerVars,
} from './mutations';
import { isLogged, STATUS_TO_API, type DayPrayer, type LoggedStatus } from './prayers';
import { usePrayerStatuses } from '@/features/shared/prayer-statuses';
import { usePrayerLocations } from './queries';

/** TD-Prayer-detail: the four statuses, worded as the design has them. */
const STATUS_OPTIONS: RadioOption<LoggedStatus>[] = [
  { value: 'prayed', label: 'Prayed' },
  { value: 'later', label: 'Prayed later' },
  { value: 'missed', label: 'Not prayed', description: 'Make it up when you can' },
  { value: 'madeUp', label: 'Made up', description: 'A missed prayer, prayed after its time' },
];

/** "Dhuhr logged as prayed" (TD-Logged). The other three are PROPOSED in the same words. */
const LOGGED_AS: Record<LoggedStatus, string> = {
  prayed: 'prayed',
  later: 'prayed later',
  missed: 'not prayed',
  madeUp: 'made up',
};

/**
 * Online: "Dhuhr logged as prayed" (TD-Logged). Offline the outbox adds
 * " · saved on this device, will sync" to "Dhuhr logged" (TD-Offline).
 */
export function loggedMessage(label: string, status: LoggedStatus): string {
  return isReachable() ? `${label} logged as ${LOGGED_AS[status]}` : `${label} logged`;
}

const NOTE_MAX = 500;
const PLACE_MIN = 2;
const PLACE_MAX = 100;

interface Draft {
  status: LoggedStatus | null;
  location: LogPlace | null;
  rating: number | null;
  note: string;
}

/** A log's place, kept with `isDefault` so an unsent log at the Masjid still reads "at the masjid" in Rhythm. */
function placeOf(id: string, place: DailyPrayerLog['prayerLocation']): LogPlace {
  return { id, name: place?.name ?? '', isDefault: place?.isDefault };
}

function draftOf(prayer: DayPrayer): Draft {
  const log = prayer.log;
  return {
    status: isLogged(prayer.status) ? prayer.status : null,
    location: log?.prayerLocationId ? placeOf(log.prayerLocationId, log.prayerLocation) : null,
    rating: log?.khushuRating ?? null,
    note: log?.notes ?? '',
  };
}

/** "It joins Home, Masjid and Work in your list of places to pray." */
export function joinsCopy(names: string[]): string {
  if (!names.length) return 'It joins your list of places to pray.'; // PROPOSED: no places yet
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `It joins ${list} in your list of places to pray.`;
}

export interface PrayerLogging {
  /** For PrayerLog's onChange: a tap on a circle. */
  onChange: (index: number, status: PrayerStatus) => void;
  /** For PrayerLog's onRowPress: the details sheet. */
  onRowPress: (index: number) => void;
  /** Logs one prayer with a status (the return banner's "Log Dhuhr"). */
  log: (prayer: DayPrayer, status: LoggedStatus) => void;
  /** The details and add-a-place sheets; render once, anywhere in the screen. */
  sheets: ReactNode;
  /** True from the moment a sheet opens until the last one has gone: the day must not change under it. */
  sheetOpen: boolean;
}

/**
 * Logging the five prayers of one day, shared by Today and Worship › Salah
 * (flows/04: editing a past day works exactly like today). PrayerLog is
 * controlled: every tap goes through the outbox, whose optimistic update
 * changes the cached day the screen renders from.
 *
 * `when` words the sheet's subtitle: "Today" or "Saturday 12 December".
 * `logsKnown`: false while the day's logs aren't known (DayPrayers): a first
 * log is then made blind, so it never overwrites a log already there.
 */
export function usePrayerLogging(day: string, prayers: DayPrayer[], when: string, logsKnown = true): PrayerLogging {
  const statuses = usePrayerStatuses();
  const logM = useOfflineMutation(logDailyPrayer);
  const updateM = useOfflineMutation(updateDailyPrayer);
  const clearM = useOfflineMutation(clearDailyPrayer);
  const [open, setOpen] = useState<{ slot: DayPrayer['slot']; sheet: 'details' | 'place' } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  // Which sheet to show once the current one has closed (two platform modals can't swap at once)
  const next = useRef<'details' | 'place' | null>(null);
  // The log as it was when the details sheet opened, which the draft was made from. Done sends
  // only what the person changed from it: the log may have changed under the open sheet (a blind
  // tap resolved to the log already there, a refetch with another device's change), and the
  // draft's untouched fields must never overwrite that (rereview3-m12 note 1)
  const openedWith = useRef<DailyPrayerLog | null>(null);
  const [visible, setVisible] = useState<'details' | 'place' | null>(null);

  const prayer = open ? (prayers.find((p) => p.slot === open.slot) ?? null) : null;

  const statusId = (status: LoggedStatus) => statuses.idOf[STATUS_TO_API[status]];

  const unavailable = () =>
    // PROPOSED: the four statuses have never reached this device (first open, offline)
    toast.show({ message: 'Couldn’t log that yet. Try again once you’re online.' });

  // Made without seeing the day: on a 409 the log already there is kept (LogPrayerVars.blind)
  const blind = logsKnown ? {} : { blind: true };

  const create = (p: DayPrayer, fields: Omit<LogPrayerVars, 'date' | 'prayerName'>, message: string) => {
    const { clientId } = logM.mutate(
      { date: day, prayerName: p.prayerName, ...fields, ...blind },
      { toast: { message, action: 'Undo', onAction: () => clearM.mutate({ date: day, id: clientId }, { toast: null }) } }
    );
  };

  const log = (p: DayPrayer, status: LoggedStatus) => {
    const id = statusId(status);
    if (!id) return unavailable();
    const statusName = STATUS_TO_API[status] as PrayerStatusName;
    const message = loggedMessage(p.label, status);
    if (!p.log) {
      create(p, { prayerStatusId: id, statusName }, message);
      return;
    }
    const before = p.log;
    const beforeStatus = isLogged(p.status) ? p.status : null;
    noteChangeOf(before.id);
    updateM.mutate(
      { date: day, id: before.id, body: { prayerStatusId: id }, statusName },
      {
        toast: {
          message,
          action: 'Undo',
          onAction: () =>
            updateM.mutate(
              {
                date: day,
                id: before.id,
                body: { prayerStatusId: before.prayerStatusId },
                statusName: beforeStatus ? STATUS_TO_API[beforeStatus] : undefined,
              },
              { toast: null }
            ),
        },
      }
    );
  };

  const onChange = (index: number, status: PrayerStatus) => {
    const p = prayers[index];
    if (p && isLogged(status)) log(p, status);
  };

  const show = (sheet: 'details' | 'place') => {
    if (visible) {
      next.current = sheet;
      setVisible(null);
    } else setVisible(sheet);
  };

  const onRowPress = (index: number) => {
    const p = prayers[index];
    if (!p) return;
    setDraft(draftOf(p));
    openedWith.current = p.log ?? null;
    setOpen({ slot: p.slot, sheet: 'details' });
    show('details');
  };

  const close = () => {
    next.current = null;
    setVisible(null);
  };

  const onClosed = () => {
    const n = next.current;
    next.current = null;
    if (n) setVisible(n);
    else {
      setOpen(null);
      setDraft(null);
    }
  };

  const done = () => {
    if (!prayer || !draft) return close();
    const { status } = draft;
    close();
    if (!status) return;
    const id = statusId(status);
    if (!id) return unavailable();
    const statusName = STATUS_TO_API[status] as PrayerStatusName;
    const missed = status === 'missed';
    const location = missed ? null : draft.location;
    const rating = missed ? null : draft.rating;
    const note = draft.note.trim();
    if (!prayer.log) {
      create(
        prayer,
        {
          prayerStatusId: id,
          statusName,
          ...(location ? { prayerLocationId: location.id, location } : {}),
          ...(rating ? { khushuRating: rating } : {}),
          ...(note ? { notes: note } : {}),
        },
        loggedMessage(prayer.label, status)
      );
      return;
    }
    // `before`: the log now, which the write goes to and Undo restores. `base`: the log the draft
    // was made from (null: none then, so every field the person set is theirs to send)
    const before = prayer.log;
    const base: Partial<DailyPrayerLog> = openedWith.current ?? {};
    const body: UpdatePrayerVars['body'] = {};
    if (base.prayerStatusId !== id) body.prayerStatusId = id;
    if ((base.prayerLocationId ?? null) !== (location?.id ?? null)) body.prayerLocationId = location?.id ?? null;
    if ((base.khushuRating ?? null) !== rating) body.khushuRating = rating;
    if ((base.notes ?? '') !== note) body.notes = note || null;
    // Already so on the log now: nothing to send for that field
    if (body.prayerStatusId === before.prayerStatusId) delete body.prayerStatusId;
    if ('prayerLocationId' in body && body.prayerLocationId === (before.prayerLocationId ?? null)) delete body.prayerLocationId;
    if ('khushuRating' in body && body.khushuRating === (before.khushuRating ?? null)) delete body.khushuRating;
    if ('notes' in body && body.notes === (before.notes ?? null)) delete body.notes;
    if (!Object.keys(body).length) return;
    noteChangeOf(before.id);
    const beforeStatus = isLogged(prayer.status) ? STATUS_TO_API[prayer.status] : undefined;
    const beforeLocation = before.prayerLocationId ? { id: before.prayerLocationId, name: before.prayerLocation?.name ?? '' } : null;
    const undo: UpdatePrayerVars['body'] = {};
    if ('prayerStatusId' in body) undo.prayerStatusId = before.prayerStatusId;
    if ('prayerLocationId' in body) undo.prayerLocationId = before.prayerLocationId ?? null;
    if ('khushuRating' in body) undo.khushuRating = before.khushuRating ?? null;
    if ('notes' in body) undo.notes = before.notes ?? null;
    updateM.mutate(
      { date: day, id: before.id, body, statusName, location },
      {
        toast: {
          // A changed status reads as a log; details alone are PROPOSED "Dhuhr saved"
          message: body.prayerStatusId ? loggedMessage(prayer.label, status) : `${prayer.label} saved`,
          action: 'Undo',
          onAction: () => updateM.mutate({ date: day, id: before.id, body: undo, statusName: beforeStatus, location: beforeLocation }, { toast: null }),
        },
      }
    );
  };

  const clear = () => {
    if (!prayer?.log) return close();
    const before = prayer.log;
    const status = isLogged(prayer.status) ? prayer.status : null;
    close();
    clearM.mutate(
      { date: day, id: before.id },
      {
        toast: {
          message: `${prayer.label} cleared`, // PROPOSED
          action: 'Undo',
          onAction: () => {
            if (!status) return;
            logM.mutate(
              {
                date: day,
                prayerName: before.prayerName,
                prayerStatusId: before.prayerStatusId,
                statusName: STATUS_TO_API[status],
                ...(before.prayerLocationId
                  ? { prayerLocationId: before.prayerLocationId, location: placeOf(before.prayerLocationId, before.prayerLocation) }
                  : {}),
                ...(before.khushuRating ? { khushuRating: before.khushuRating } : {}),
                ...(before.notes ? { notes: before.notes } : {}),
                ...blind,
              },
              { toast: null }
            );
          },
        },
      }
    );
  };

  const sheets = (
    <>
      <PrayerDetailsSheet
        visible={visible === 'details' && !!prayer && !!draft}
        prayer={prayer}
        when={when}
        draft={draft}
        onDraft={setDraft}
        onDone={done}
        onClear={clear}
        onAddPlace={() => show('place')}
        onClose={close}
        onClosed={onClosed}
      />
      <AddPlaceSheet
        visible={visible === 'place'}
        onAdded={(place) => {
          setDraft((d) => (d ? { ...d, location: place } : d));
          show('details');
        }}
        onCancel={() => show('details')}
        onClosed={onClosed}
      />
    </>
  );

  return { onChange, onRowPress, log, sheets, sheetOpen: open !== null };
}

interface DetailsProps {
  visible: boolean;
  prayer: DayPrayer | null;
  when: string;
  draft: Draft | null;
  onDraft: (d: Draft) => void;
  onDone: () => void;
  onClear: () => void;
  onAddPlace: () => void;
  onClose: () => void;
  onClosed: () => void;
}

/** TD-Prayer-detail and TD-Prayer-notprayed: everything but the status is optional. */
export function PrayerDetailsSheet({ visible, prayer, when, draft, onDraft, onDone, onClear, onAddPlace, onClose, onClosed }: DetailsProps) {
  const styles = useStyles();
  const { data: locations } = usePrayerLocations();
  const d = draft ?? { status: null, location: null, rating: null, note: '' };
  const notPrayed = d.status === 'missed';
  const at = prayer?.time ? `${when} at ${prayer.time}` : when;
  // The chosen place shows even if it isn't in the list yet (just added, or archived)
  const places = [...(locations ?? [])];
  if (d.location && !places.some((p) => p.id === d.location!.id)) places.push({ ...d.location });

  return (
    <Sheet
      visible={visible}
      title={prayer?.label ?? ''}
      size="large"
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={onDone}>
            Done
          </Button>
          {prayer?.log ? (
            <Button variant="quiet" size="lg" block onPress={onClear}>
              Clear this log
            </Button>
          ) : null}
        </>
      }
    >
      <Text variant="caption" color="inkMuted" style={styles.subtitle}>
        {`${at} · everything here is optional`}
      </Text>
      <RadioGroup label="How it went" value={d.status} onChange={(status) => onDraft({ ...d, status })} options={STATUS_OPTIONS} />
      {notPrayed ? (
        <Notice icon="clock">When you make it up, change this to Made up. There’s no time limit.</Notice>
      ) : (
        <>
          <View style={styles.block}>
            <Text variant="overline" color="inkMuted" accessibilityRole="header">
              Where
            </Text>
            <View style={styles.chips}>
              {places.map((place) => (
                <Chip
                  key={place.id}
                  selected={d.location?.id === place.id}
                  onChange={(on) => onDraft({ ...d, location: on ? { id: place.id, name: place.name, isDefault: place.isDefault } : null })}
                >
                  {place.name}
                </Chip>
              ))}
              <Chip icon="plus" selected={false} onChange={onAddPlace}>
                Add a place
              </Chip>
            </View>
          </View>
          <View style={styles.block}>
            <Text variant="overline" color="inkMuted" accessibilityRole="header">
              How present you felt
            </Text>
            <Rating
              label="How present you felt, 1 to 5"
              value={d.rating ?? undefined}
              onChange={(rating) => onDraft({ ...d, rating })}
              lowLabel="Distracted"
              highLabel="Fully present"
            />
          </View>
        </>
      )}
      <TextField
        label="Note"
        placeholder="Anything you want to remember"
        multiline
        maxLength={NOTE_MAX}
        value={d.note}
        onChangeText={(note) => onDraft({ ...d, note })}
      />
      <View style={styles.private}>
        <Icon name="lock" size={16} color="inkMuted" />
        <Text variant="caption" color="inkMuted">
          Only you can see this.
        </Text>
      </View>
    </Sheet>
  );
}

interface AddPlaceProps {
  visible: boolean;
  onAdded: (place: LogPlace) => void;
  onCancel: () => void;
  onClosed: () => void;
}

/** TD-Add-place: POST /customization/prayer-locations; the new place is chosen at once. */
export function AddPlaceSheet({ visible, onAdded, onCancel, onClosed }: AddPlaceProps) {
  const styles = useStyles();
  const { data: locations } = usePrayerLocations();
  const add = useOfflineMutation(addPrayerLocation);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | undefined>();

  const submit = () => {
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (trimmed.length < PLACE_MIN || trimmed.length > PLACE_MAX) {
      setError('Use 2 to 100 characters'); // PROPOSED
      return;
    }
    const taken = locations?.find((l) => sameName(l.name, trimmed));
    if (taken) {
      // The API refuses a name already used, ignoring case (api note 58); choose that one instead
      setName('');
      setError(undefined);
      onAdded({ id: taken.id, name: taken.name, isDefault: taken.isDefault });
      return;
    }
    const { clientId } = add.mutate({ name: trimmed }, { toast: null });
    setName('');
    setError(undefined);
    onAdded({ id: clientId, name: trimmed });
  };

  return (
    <Sheet
      visible={visible}
      title="Add a place"
      onClose={onCancel}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={submit}>
            Add place
          </Button>
          <Button
            variant="quiet"
            size="lg"
            block
            onPress={() => {
              setName('');
              setError(undefined);
              onCancel();
            }}
          >
            Cancel
          </Button>
        </>
      }
    >
      <Text color="inkMuted" style={styles.lead}>
        {joinsCopy((locations ?? []).map((l) => l.name))}
      </Text>
      <TextField
        label="Name"
        value={name}
        onChangeText={(v) => {
          setName(v);
          if (error) setError(undefined);
        }}
        helper="2 to 100 characters"
        error={error}
        maxLength={PLACE_MAX}
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  subtitle: { marginTop: -t.space[3] },
  lead: { marginTop: -t.space[2] },
  block: { gap: t.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  private: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], marginTop: -t.space[2] },
}));

