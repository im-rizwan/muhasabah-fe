import type { RoutineItem } from '@/api/routine';
import type { CustomItem } from '@/api/lists';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Sheet } from '@/components/ui/Sheet';
import { useList } from '@/features/lists/queries';
import { SheetLead } from '@/features/shared/FormParts';
import { ICON_OF } from '../logic';
import { STARTER_GROUPS, type Starter } from '../starters';

/** The five prayers can be in a routine once; anything else as often as they like. */
const taken = (starter: Starter, items: readonly RoutineItem[]) => starter.kind === 'PRAYERS' && items.some((i) => i.kind === 'PRAYERS' && !i.archivedAt);

export interface AddSheetProps {
  /** Read the lists it offers from before it opens. */
  readAhead?: boolean;
  /** What it is added to, when that isn't the main routine. */
  title?: string;
  visible: boolean;
  items: readonly RoutineItem[];
  /** With the person's lists, to find the dhikr or prayer it stands for. */
  onChoose: (starter: Starter, lists: readonly CustomItem[]) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** Choosing what to add to the routine; its size and days come next. */
export function AddSheet({ title = 'Add to your routine', readAhead = true, visible, items, onChoose, onClose, onClosed }: AddSheetProps) {
  const dhikr = useList('dhikr-types', readAhead || visible);
  const prayers = useList('other-prayer-types', readAhead || visible);
  const food = useList('nutrition-foods', readAhead || visible);
  const lists = [...(dhikr.data ?? []), ...(prayers.data ?? []), ...(food.data ?? [])];
  return (
    <Sheet visible={visible} title={title} size="large" onClose={onClose} onClosed={onClosed}>
      <SheetLead>Pick one. You choose its size and days next, and small is a good size.</SheetLead>
      {STARTER_GROUPS.map((g) => (
        <ListGroup key={g.title} title={g.title}>
          {g.starters
            .filter((s) => !taken(s, items))
            .map((s) => (
              <ListRow key={s.id} icon={ICON_OF[s.kind]} title={s.title} subtitle={s.hint} onPress={() => onChoose(s, lists)} />
            ))}
        </ListGroup>
      ))}
    </Sheet>
  );
}
