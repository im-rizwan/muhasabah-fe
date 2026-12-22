import { View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { LIST_ITEM } from '@/components/web/aria';
import { makeStyles } from '@/theme';
import type { Kpi } from '../numbers';

export interface KpisProps {
  items: readonly Kpi[];
  /** The same numbers for the range before, and how it is named: "24 in November". */
  before?: { items: readonly Kpi[]; words: string } | null;
}

/** The key numbers, two by two in one card, each with the range before beside it in plain words. */
export function Kpis({ items, before }: KpisProps) {
  const styles = useStyles();
  return (
    <View style={styles.card} accessibilityRole="list" accessibilityLabel="Key numbers">
      {items.map((k, i) => {
        const was = before?.items.find((b) => b.key === k.key)?.compare;
        const then = k.compare !== undefined && was !== undefined ? `${was} ${before!.words}` : null;
        return (
          <View
            key={k.key}
            style={[styles.tile, i % 2 === 1 && styles.right, i > 1 && styles.under]}
            accessible
            accessibilityLabel={[`${k.label}: ${k.value}${k.of ? ` ${k.of}` : ''}`, then].filter(Boolean).join(', ')}
            {...LIST_ITEM}
          >
            <View style={styles.figure}>
              <Text variant="figure" style={styles.value}>
                {k.value}
              </Text>
              {k.of ? (
                <Text variant="caption" color="inkMuted" tabular>
                  {k.of}
                </Text>
              ) : null}
            </View>
            <Text variant="caption" weight={500}>
              {k.label}
            </Text>
            {then ? (
              <Text variant="caption" color="inkMuted" tabular>
                {then}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  tile: { width: '50%', paddingVertical: t.space[4], paddingHorizontal: t.space[4] },
  right: { borderLeftWidth: 1, borderLeftColor: t.colors.line },
  under: { borderTopWidth: 1, borderTopColor: t.colors.line },
  figure: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  value: { flexShrink: 1 },
}));
