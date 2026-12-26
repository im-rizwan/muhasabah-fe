import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { EVERY_DAY } from '@/features/routine/logic';
import { HowOften } from '@/features/routine/ui/HowOften';
import { Mover } from '@/features/routine/ui/ItemSheet';
import { ChipGroup, CountRow } from '@/features/shared/FormParts';
import { makeStyles } from '@/theme';
import { daysWords, draftProblem, ITEM_NAME_MAX, kindOf, KINDS, PER_DAY_MAX, WORD_MAX, type ItemDraft } from '../logic';

export interface ThingSheetProps {
  visible: boolean;
  /** The list it is in. */
  listName: string;
  draft: ItemDraft;
  onDraft: (d: ItemDraft) => void;
  savedName: string;
  /** How often it was logged. What is kept of it is settled from the first on. */
  uses: number;
  example: string;
  onSave: () => void;
  /** Added, and straight on to the next. */
  onSaveAndNext?: () => void;
  onPutAway: () => void;
  onDelete: () => void;
  place?: { at: number; of: number };
  onMove?: (way: -1 | 1) => void;
  /** The reminder for it, on the phone. */
  reminder?: ReactNode;
  onClose: () => void;
  onClosed?: () => void;
}

/** One thing in a list: its name, what is kept of it, and the days it is for. */
export function ThingSheet({ visible, listName, draft, onDraft, savedName, uses, example, onSave, onSaveAndNext, onPutAway, onDelete, place, onMove, reminder, onClose, onClosed }: ThingSheetProps) {
  const styles = useStyles();
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (visible) setTried(false);
  }, [visible]);
  const editing = draft.id !== null;
  const problem = tried ? draftProblem(draft) : null;
  const set = (part: Partial<ItemDraft>) => onDraft({ ...draft, ...part });
  const once = (action: () => void) => () => {
    if (visible) action();
  };
  const checked = (action: () => void) => once(() => (draftProblem(draft) ? setTried(true) : (setTried(false), action())));
  const counted = draft.kind === 'COUNT' || draft.kind === 'AMOUNT';

  return (
    <Sheet
      visible={visible}
      title={editing ? savedName : `Add to ${listName}`}
      size="large"
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={checked(onSave)}>
            {editing ? 'Save changes' : 'Add it'}
          </Button>
          {!editing && onSaveAndNext ? (
            <Button variant="quiet" size="lg" block onPress={checked(onSaveAndNext)}>
              Add it, and another
            </Button>
          ) : null}
          {editing ? (
            <>
              <Button variant="quiet" size="lg" block onPress={once(onPutAway)}>
                Put it away, and keep its days
              </Button>
              <Button variant="quiet" size="lg" block onPress={once(onDelete)}>
                Delete it
              </Button>
            </>
          ) : null}
        </>
      }
    >
      <TextField
        label="What to call it"
        value={draft.name}
        onChangeText={(name) => set({ name })}
        placeholder={example}
        maxLength={ITEM_NAME_MAX}
        autoCapitalize="sentences"
        error={problem?.field === 'name' ? problem.message : undefined}
      />

      <View style={styles.group}>
        <SectionTitle flush>What you keep of it</SectionTitle>
        {uses > 0 ? (
          <Text variant="caption" color="inkMuted">
            {`${kindOf(draft.kind).label}${draft.pair ? ', as two numbers' : ''}. This stays as it is once something is logged, so old days can still be read. To keep something else, add a new one.`}
          </Text>
        ) : (
          <RadioGroup label="What you keep of it" options={KINDS.map((k) => ({ ...k }))} value={draft.kind} onChange={(kind) => set({ kind, ...(kind === 'AMOUNT' ? null : { pair: false }) })} />
        )}
        {counted ? (
          <TextField
            label={draft.kind === 'COUNT' ? 'What you count' : 'Measured in'}
            value={draft.word}
            onChangeText={(word) => set({ word })}
            placeholder={draft.kind === 'COUNT' ? 'glasses' : 'kg'}
            helper="You can leave this empty."
            maxLength={WORD_MAX}
            autoCapitalize="none"
            error={problem?.field === 'word' ? problem.message : undefined}
          />
        ) : null}
        {draft.kind === 'AMOUNT' && uses === 0 ? <Switch label="Two numbers" description="Like 120/80" checked={draft.pair} onChange={(pair) => set({ pair })} /> : null}
      </View>

      <View style={styles.group}>
        <SectionTitle flush note={draft.when && !draftProblem({ ...draft, name: 'x', word: '' }) ? daysWords(draft) : undefined}>
          When
        </SectionTitle>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="When">
          <Chip selected={!draft.when} onChange={() => set({ when: null, perDay: 1 })}>
            Whenever it happens
          </Chip>
          <Chip selected={!!draft.when} onChange={() => draft.when || set({ when: { days: [...EVERY_DAY] } })}>
            On set days
          </Chip>
        </View>
        {draft.when ? (
          <>
            <HowOften value={draft.when} ways={['days', 'every', 'month']} onChange={(when) => set({ when })} />
            {problem?.field === 'when' ? (
              <Text variant="caption" color="danger" accessibilityRole="alert">
                {problem.message}
              </Text>
            ) : null}
            <ChipGroup heading="How often on such a day">
              {Array.from({ length: PER_DAY_MAX }, (_, i) => i + 1).map((n) => (
                <Chip key={n} selected={draft.perDay === n} onChange={() => set({ perDay: n })} accessibilityLabel={n === 1 ? 'Once' : `${n} times`}>
                  {n === 1 ? 'Once' : String(n)}
                </Chip>
              ))}
            </ChipGroup>
          </>
        ) : null}
        <Text variant="caption" color="inkMuted">
          {draft.when ? 'It waits for you on Today on those days. A day without it is only a day without it: nothing counts it as missed.' : 'It stays in its list, ready for when you need it.'}
        </Text>
      </View>
      {reminder}

      {editing && place && place.of > 1 && onMove ? (
        <CountRow label="Its place in the list" caption={`${place.at} of ${place.of}`}>
          <Mover onMove={onMove} up={place.at > 1} down={place.at < place.of} />
        </CountRow>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[2], alignItems: 'stretch' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
