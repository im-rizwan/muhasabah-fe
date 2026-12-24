import { useCallback, useRef, useState } from 'react';
import { FlatList, type ViewToken } from 'react-native';
import { indexOf } from '@/quran/places';
import { unitCount, unitOf, units, type Unit } from '../units';
import { UnitView, type Shown } from './UnitView';

export interface VerseListProps {
  shown: Shown;
  /** The verse to open at, by its index. Another one needs another `key`: the list doesn't jump, it begins there. */
  start: number;
  /** The first and last verse in sight, by index, whenever they change. */
  onSeen: (first: number, last: number) => void;
  topInset?: number;
  bottomInset: number;
}

const AHEAD = 24;
const BACK = 12;

/**
 * The whole Quran, from any verse, in both directions. It begins with the verse asked for as its very first item, so
 * opening in the middle of Al-Baqarah is as quick and as exact as opening Al-Fatihah; what comes before is added
 * above as someone scrolls up, and the list keeps what they're looking at in place.
 */
export function VerseList({ shown, start, onSeen, topInset = 0, bottomInset }: VerseListProps) {
  const { mode } = shown;
  const [[from, to], setSpan] = useState(() => {
    const at = unitOf(mode, start);
    return [at, Math.min(unitCount(mode), at + AHEAD)] as const;
  });
  const seen = useRef(onSeen);
  seen.current = onSeen;
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<Unit>[] }) => {
    const first = viewableItems[0]?.item;
    const last = viewableItems[viewableItems.length - 1]?.item;
    if (first && last) seen.current(indexOf({ surah: first.surah, verse: first.from }), indexOf({ surah: last.surah, verse: last.to }));
  }, []);
  return (
    <FlatList
      testID="verses"
      data={units(mode, from, to)}
      keyExtractor={(u) => String(u.at)}
      renderItem={({ item }) => <UnitView unit={item} shown={shown} />}
      extraData={shown}
      onEndReached={() => setSpan(([a, b]) => [a, Math.min(unitCount(mode), b + AHEAD)])}
      onEndReachedThreshold={2}
      onStartReached={() => setSpan(([a, b]) => [Math.max(0, a - BACK), b])}
      onStartReachedThreshold={1}
      maintainVisibleContentPosition={KEEP_PLACE}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={IN_SIGHT}
      initialNumToRender={4}
      windowSize={9}
      contentContainerStyle={{ paddingTop: topInset, paddingBottom: bottomInset }}
    />
  );
}

const KEEP_PLACE = { minIndexForVisible: 0 };
// In sight: all of it, or a third of the screen of a verse that is longer than the screen
const IN_SIGHT = { viewAreaCoveragePercentThreshold: 33 };
