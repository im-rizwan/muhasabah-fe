import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { makeStyles } from '@/theme';
import type { DayPiece } from './day-pieces';
import { loggedToast, STATUS_OPTIONS } from './PrayerSheets';
import type { LoggedStatus } from './prayers';

type Back = () => void;

/** What one sweep did, and what it still asks. */
interface Swept {
  /** The things in it that aren't prayers: done as the finger lifted. */
  things: { name: string; backs: Back[] };
  /** The prayers in it, as they were then: each logs on the day it belongs to, also past midnight. */
  prayers: readonly DayPiece[];
  /** What was answered so far. */
  logged: { name: string; status: LoggedStatus; back: Back }[];
}

const NAMES = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** "3 things are done, and Dhuhr is logged". One sentence for all of a sweep, and one Undo. */
export function sweptWords({ things, logged, left }: { things: { name: string; n: number }; logged: readonly { name: string; status: LoggedStatus }[]; left: readonly string[] }): string {
  const done = things.n === 1 ? `${things.name} is done` : things.n ? `${things.n} things are done` : '';
  const one = logged.every((p) => p.status === logged[0]!.status);
  const names = NAMES(logged.map((p) => p.name));
  if (logged.length && !done) return one ? loggedToast(names, logged[0]!.status).message : `${names} logged`;
  if (logged.length) return `${done}, and ${names} ${logged.length > 1 ? 'are' : 'is'} logged`;
  return done && left.length ? `${done}. ${NAMES(left)} ${left.length > 1 ? 'aren’t' : 'isn’t'} logged` : done;
}

/**
 * What comes of a sweep over several pieces of the day's bar (DaySlide), or of
 * marking several in its "…". What is only done or not is done at once. A
 * prayer never is: a sweep says that it was passed, not how it was prayed. So
 * the prayers in it are asked about, together and once, and **only an answer
 * logs one** (`DayPiece.answer`, which nothing else calls). Closed without one,
 * the things stay done and the prayers stay as they were. One Undo at the end
 * takes back all of it.
 *
 * `now`: the pieces as they are, so that a prayer that was logged meanwhile
 * from another phone isn't logged again.
 */
export function useSwept(now: readonly DayPiece[]): { several: (all: readonly DayPiece[]) => void; sheet: ReactNode } {
  const styles = useStyles();
  const [asked, setAsked] = useState<Swept | null>(null);
  const [open, setOpen] = useState(false);
  /** Of the prayers that are asked about, those the next answer isn't for. */
  const [apart, setApart] = useState<readonly string[]>([]);
  // Read as the sheet has gone, which can be before the last answer is drawn
  const latest = useRef<Swept | null>(null);
  const keep = (to: Swept | null) => {
    latest.current = to;
    setAsked(to);
  };

  const say = ({ things, prayers, logged }: Swept) => {
    const backs = [...things.backs, ...logged.map((p) => p.back)];
    if (!backs.length) return;
    const left = prayers.filter((p) => !logged.some((l) => l.name === p.name)).map((p) => p.name);
    toast.show({ message: sweptWords({ things: { name: things.name, n: things.backs.length }, logged, left }), action: 'Undo', onAction: () => backs.forEach((b) => b()) });
  };

  const several = (all: readonly DayPiece[]) => {
    const things = all.filter((p) => p.to);
    const prayers = all.filter((p) => p.answer);
    const swept: Swept = { things: { name: things[0]?.name ?? '', backs: things.map((p) => p.to!(p.stops.length - 1)) }, prayers, logged: [] };
    if (!prayers.length) return say(swept);
    setApart([]);
    keep(swept);
    setOpen(true);
  };

  const left = asked ? asked.prayers.filter((p) => !asked.logged.some((l) => l.name === p.name)) : [];
  const chosen = left.filter((p) => !apart.includes(p.id));

  const answer = (status: LoggedStatus) => {
    if (!asked || !open) return;
    const logged = [...asked.logged];
    let couldnt = false;
    for (const p of chosen) {
      const same = now.find((x) => x.id === p.id && x.on === p.on);
      // Logged meanwhile, from another phone: that one stands
      if (same && !same.answer) continue;
      const back = p.answer!(status);
      if (back) logged.push({ name: p.name, status, back });
      else couldnt = true;
    }
    const prayers = asked.prayers.filter((p) => !chosen.includes(p) || couldnt || logged.some((l) => l.name === p.name));
    keep({ ...asked, prayers, logged });
    setApart([]);
    if (couldnt || chosen.length === left.length) setOpen(false);
  };

  const names = left.map((p) => p.name);
  const sheet = (
    <Sheet
      visible={open}
      title={names.length > 1 ? 'How did you pray these?' : `How did you pray ${names[0] ?? ''}?`}
      onClose={() => setOpen(false)}
      onClosed={() => {
        if (latest.current) say(latest.current);
        keep(null);
      }}
      actions={
        <Button variant="quiet" size="lg" block onPress={() => setOpen(false)}>
          Not now
        </Button>
      }
    >
      <Text variant="caption" color="inkMuted" style={styles.words}>
        {names.length > 1 ? 'Nothing is logged until you choose. Was one of them different? Tap its name to answer it by itself after.' : 'It’s logged only when you choose.'}
      </Text>
      {left.length > 1 ? (
        <View style={styles.chips}>
          {left.map((p) => (
            <Chip key={p.id} selected={!apart.includes(p.id)} onChange={(on) => setApart(on ? apart.filter((id) => id !== p.id) : [...apart, p.id])}>
              {p.name}
            </Chip>
          ))}
        </View>
      ) : null}
      <ListGroup>
        {STATUS_OPTIONS.map(({ value, label, description }) => (
          <ListRow key={value} title={label} subtitle={description} chevron={false} onPress={chosen.length ? () => answer(value) : undefined} />
        ))}
      </ListGroup>
    </Sheet>
  );
  return { several, sheet };
}

const useStyles = makeStyles((t) => ({
  words: { marginBottom: t.space[3] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2], marginBottom: t.space[4] },
}));
