import { Pressable, View } from 'react-native';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { isHovered, usePressFade } from '@/components/web/hover';
import { LIST_ITEM } from '@/components/web/aria';
import { makeStyles, size as sizes } from '@/theme';
import type { PartRow } from '../numbers';
import type { Show } from '../show';

/** One row for each thing: how often it was there, as a bar and in words. Pressing one shows it on its own. */
export function PartRows({ rows, onShow }: { rows: readonly PartRow[]; onShow: (show: Show) => void }) {
  const styles = useStyles();
  const fade = usePressFade();
  return (
    <View style={styles.card} accessibilityRole="list">
      {rows.map(({ thing, share, words, detail, show }, i) => (
        <View key={thing.key} {...LIST_ITEM}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[thing.label, words, detail].filter(Boolean).join(', ')}
            accessibilityHint="Shows it on its own"
            onPress={() => onShow(show)}
            style={(s) => [styles.row, fade, i > 0 && styles.divider, (s.pressed || isHovered(s)) && styles.pressed]}
          >
            <Icon name={thing.icon} size={sizes.iconSm} color="accent" />
            <View style={styles.body}>
              <View style={styles.head}>
                <Text style={styles.name}>{thing.label}</Text>
                <Text variant="caption" color="inkMuted" tabular>
                  {words}
                </Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.round(Math.min(1, share) * 100)}%` }]} />
              </View>
              {detail ? (
                <Text variant="caption" color="inkMuted" tabular>
                  {detail}
                </Text>
              ) : null}
            </View>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const TRACK = 6;

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingVertical: t.space[3], paddingHorizontal: t.space[4], minHeight: t.size.targetMin },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  body: { flex: 1, minWidth: 0, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space[3] },
  name: { flexShrink: 1 },
  track: { height: TRACK, borderRadius: t.radius.full, backgroundColor: t.colors.presence0, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: t.radius.full, backgroundColor: t.colors.presence3 },
}));
