import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Goal, RoutineItem } from '@/api/routine';
import type { InsightArea } from '@/api/rhythm';
import { Button } from '@/components/ui/Button';
import { GlideRow } from '@/components/glide/GlideRow';
import { Chip } from '@/components/ui/Chip';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { AREAS } from '../areas';
import { EVERYTHING, showName, tidy, type Show } from '../show';

export interface ShowBarProps {
  show: Show;
  onShow: (show: Show) => void;
  /** Opens the full choice. */
  onChoose: () => void;
  items: readonly RoutineItem[];
  goals: readonly Goal[];
}

/** What Rhythm shows, in one line: everything, the routine, or the person's own choice. */
export function ShowBar({ show, onShow, onChoose, items, goals }: ShowBarProps) {
  const styles = useStyles();
  const own = show.kind === 'mix' || show.kind === 'goal';
  return (
    <GlideRow style={styles.wrap} role="group" label="What to show">
      <Chip selected={show.kind === 'all'} onChange={() => onShow(EVERYTHING)} accessibilityLabel="Everything">
        All
      </Chip>
      {items.length ? (
        <Chip selected={show.kind === 'routine'} onChange={() => onShow({ kind: 'routine' })} accessibilityLabel="My routine">
          Routine
        </Chip>
      ) : null}
      <Chip opens selected={own} onChange={onChoose} accessibilityLabel={own ? `${showName(show, { items, goals })}. Change what to show` : 'Choose what to show'}>
        {own ? showName(show, { items, goals }) : 'Choose…'}
      </Chip>
    </GlideRow>
  );
}

export interface ShowSheetProps {
  visible: boolean;
  show: Show;
  items: readonly RoutineItem[];
  goals: readonly Goal[];
  onShow: (show: Show) => void;
  onClose: () => void;
}

const toggled = <T,>(list: readonly T[], value: T): T[] => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

/**
 * Any mix of areas and things from the routine, seen together, or one goal.
 * A goal is its own view, so choosing one lets the rest go.
 */
export function ShowSheet({ visible, show, items, goals, onShow, onClose }: ShowSheetProps) {
  const styles = useStyles();
  const [draft, setDraft] = useState<Show>(show);
  useEffect(() => {
    if (visible) setDraft(show);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- starts from what is on screen each time it opens
  }, [visible]);
  const mix = draft.kind === 'mix' ? draft : { kind: 'mix' as const, areas: [] as InsightArea[], items: [] as string[] };
  const chosen = tidy(draft);
  return (
    <Sheet
      visible={visible}
      title="What to show"
      onClose={onClose}
      actions={
        <Button variant="primary" size="lg" block onPress={() => onShow(chosen)}>
          {chosen.kind === 'all' ? 'Show everything' : 'Show these'}
        </Button>
      }
    >
      <Text color="inkMuted">Choose one, or as many as you like, to see them side by side.</Text>
      <View style={styles.group}>
        <SectionTitle>Areas</SectionTitle>
        <View style={styles.wrap} role="group" accessibilityLabel="Areas">
          {AREAS.map((a) => (
            <Chip key={a.area} selected={mix.areas.includes(a.area)} onChange={() => setDraft({ ...mix, areas: toggled(mix.areas, a.area) })}>
              {a.label}
            </Chip>
          ))}
        </View>
      </View>
      {items.length ? (
        <View style={styles.group}>
          <SectionTitle>From your routine</SectionTitle>
          <View style={styles.wrap} role="group" accessibilityLabel="From your routine">
            {items.map((i) => (
              <Chip key={i.id} selected={mix.items.includes(i.id)} onChange={() => setDraft({ ...mix, items: toggled(mix.items, i.id) })}>
                {i.name}
              </Chip>
            ))}
          </View>
        </View>
      ) : null}
      {goals.length ? (
        <View style={styles.group}>
          <SectionTitle>Or one goal</SectionTitle>
          <View style={styles.wrap} role="group" accessibilityLabel="Or one goal">
            {goals.map((g) => (
              <Chip key={g.id} selected={draft.kind === 'goal' && draft.id === g.id} onChange={(on) => setDraft(on ? { kind: 'goal', id: g.id } : EVERYTHING)}>
                {g.title}
              </Chip>
            ))}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  group: { gap: t.space[2] },
}));
