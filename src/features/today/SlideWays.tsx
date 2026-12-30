import { useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { CheckRow } from '@/components/ui/CheckRow';
import type { ZoomLevel } from '@/components/ui/day-zoom';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { PhoneOnly } from '@/components/ui/PhoneOnly';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import type { DayPiece } from './day-pieces';

type Step = 'ways' | 'several' | 'which' | 'where' | 'how';

export interface SlideWaysProps {
  /** What the bar shows now. */
  pieces: readonly DayPiece[];
  /** Whether that is today: only today's things can be moved. */
  isToday: boolean;
  level: ZoomLevel;
  /** There is a day before the one that is shown, and one after it. */
  before: boolean;
  after: boolean;
  onSeveral: (pieces: DayPiece[]) => void;
  onMove: (piece: DayPiece, after: string | null) => void;
  /** To the day before, or after. */
  onBeside: (way: -1 | 1) => void;
  onLevel: (level: ZoomLevel) => void;
}

const WEB = Platform.OS === 'web';
/** What a hand can do on the bar, in the order in which it is met. */
const HOW: readonly [string, string][] = [
  ['Slide', 'Names each thing as you pass it. It never logs anything.'],
  ['Tap', 'Opens a thing with its options. So does a tap on its name over the bar.'],
  ['Slide, then pull up', 'Does it, or fills it as far as you pull. Down takes it back.'],
  ['Hold, then sweep', 'Marks everything you sweep over as done. For prayers whose time has come, it asks how you prayed them.'],
  ['Hold, then pull down', 'Takes a thing out, to put it elsewhere in today.'],
  ['Slide to the arrow at an end', 'Brings in the day before, or the one after. Let go there to go to it, or turn back. A tap on the arrow works too.'],
  [WEB ? 'Pinch, or Ctrl and the wheel' : 'Pinch', 'Steps back to seven days, then to the last five weeks. Tap a day to open it.'],
];

/**
 * Everything the bar on Today does by hand, as things to press: for whoever
 * doesn't know the gestures, can't make them, or uses a keyboard or a screen
 * reader. A small button beside the count opens it.
 */
export function SlideWays({ pieces, isToday, level, before, after: hasAfter, onSeveral, onMove, onBeside, onLevel }: SlideWaysProps) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('ways');
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [moving, setMoving] = useState<string | null>(null);
  const after = useRef<(() => void) | null>(null);
  const paints = pieces.filter((p) => p.paints);
  const moves = isToday ? pieces.filter((p) => p.moves) : [];
  const thing = pieces.find((p) => p.id === moving);
  const show = () => {
    setStep('ways');
    setChosen([]);
    setMoving(null);
    setOpen(true);
  };
  const go = (what: () => void) => {
    setOpen(false);
    what();
  };
  const title = { ways: 'Your day’s bar', several: 'Mark several as done', which: 'What would you like to move?', where: thing ? `Where does ${thing.name} go today?` : '', how: 'How the bar works' }[step];
  return (
    <>
      <View style={styles.button}>
        <IconButton icon="more" label="More ways to use the bar" onPress={show} testID="slide-ways" />
      </View>
      <Sheet
        visible={open}
        title={title}
        onClose={() => setOpen(false)}
        onClosed={() => {
          const then = after.current;
          after.current = null;
          then?.();
        }}
        actions={
          step === 'several' ? (
            <Button variant="primary" size="lg" block disabled={!chosen.length} onPress={() => {
                // It may ask something, in a sheet of its own: this one goes first
                after.current = () => onSeveral(paints.filter((p) => chosen.includes(p.id)));
                setOpen(false);
              }}>
              {paints.some((p) => p.prayer && chosen.includes(p.id)) ? 'Go on' : chosen.length > 1 ? `Mark ${chosen.length} as done` : 'Mark as done'}
            </Button>
          ) : undefined
        }
      >
        {step === 'ways' ? (
          <ListGroup>
            {[
              paints.length > 1 ? <ListRow key="several" icon="check" title="Mark several as done" subtitle="For prayers, you say how you prayed them" chevron onPress={() => setStep('several')} /> : null,
              moves.length ? <ListRow key="move" icon="clock" title="Move something" subtitle="For today only" chevron onPress={() => setStep('which')} /> : null,
              before ? <ListRow key="before" icon="chevron-left" title={isToday ? 'Yesterday' : 'The day before'} onPress={() => go(() => onBeside(-1))} /> : null,
              hasAfter ? <ListRow key="after" icon="chevron-right" title="The day after" onPress={() => go(() => onBeside(1))} /> : null,
              level !== 1 ? <ListRow key="week" icon="rhythm" title="Seven days" onPress={() => go(() => onLevel(1))} /> : null,
              level !== 2 ? <ListRow key="weeks" icon="rhythm" title="The last five weeks" onPress={() => go(() => onLevel(2))} /> : null,
              <ListRow key="how" icon="learn" title="How the bar works" chevron onPress={() => setStep('how')} />,
            ].filter((r) => r !== null)}
          </ListGroup>
        ) : step === 'several' ? (
          <View>
            {paints.map((p, i) => {
              const on = chosen.includes(p.id);
              return (
                <CheckRow key={p.id} state={on ? 'done' : 'open'} markLabel={`${p.name}: ${on ? 'chosen' : 'not chosen'}`} onMark={() => setChosen(on ? chosen.filter((id) => id !== p.id) : [...chosen, p.id])} divider={i > 0}>
                  <Text variant="body">{p.name}</Text>
                </CheckRow>
              );
            })}
          </View>
        ) : step === 'which' ? (
          <ListGroup>
            {moves.map((p) => (
              <ListRow
                key={p.id}
                title={p.name}
                chevron
                onPress={() => {
                  setMoving(p.id);
                  setStep('where');
                }}
              />
            ))}
          </ListGroup>
        ) : step === 'where' && thing ? (
          <ListGroup>
            {pieces
              .filter((p) => p.prayer && p.id !== 'last-night')
              .map((p) => (
                <ListRow key={p.id} icon="salah" title={`After ${p.name}`} onPress={() => go(() => onMove(thing, lastAfter(pieces, p.id, thing.id)))} />
              ))}
          </ListGroup>
        ) : (
          <View style={styles.how}>
            {HOW.map(([what, does]) => (
              <View key={what} accessible>
                <Text variant="body" weight={600}>
                  {what}
                </Text>
                <Text color="inkMuted">{does}</Text>
              </View>
            ))}
            {WEB ? <PhoneOnly>In the phone app you also feel each piece as you pass it.</PhoneOnly> : null}
          </View>
        )}
      </Sheet>
    </>
  );
}

/** The last thing that already stands between this prayer and the next: what is put after a prayer comes behind them. */
export function lastAfter(pieces: readonly DayPiece[], prayer: string, moving: string): string {
  const others = pieces.filter((p) => p.id !== moving);
  let at = others.findIndex((p) => p.id === prayer);
  while (others[at + 1] && !others[at + 1]!.prayer) at += 1;
  return others[at]?.id ?? prayer;
}

const useStyles = makeStyles((t) => ({
  // 48 to touch, in a line that is only as high as its words
  button: { marginVertical: -t.space[3], marginRight: -t.space[3] },
  how: { gap: t.space[3], paddingBottom: t.space[3] },
}));
