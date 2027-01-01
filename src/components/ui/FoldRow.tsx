import { Pressable, View } from 'react-native';
import { ariaExpanded } from '@/components/web/aria';
import { isHovered, usePressFade } from '@/components/web/hover';
import { makeStyles, size as sizes } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';

export interface FoldRowProps {
  title: string;
  subtitle?: string;
  /** Quiet words at the end, e.g. "2 done". */
  value?: string;
  open: boolean;
  onPress: () => void;
  /** Shows more of what stands above it, so it takes the accent. Otherwise it's a thing with rows of its own. */
  more?: boolean;
  /** The name of what follows, as a heading in the card. */
  band?: boolean;
  divider?: boolean;
}

const ROW_MIN_HEIGHT = 52;

/** A row in a card that opens and closes in place: the arrow points down for as long as there is something to see. */
export function FoldRow({ title, subtitle, value, open, onPress, more = false, band = false, divider = false }: FoldRowProps) {
  const styles = useStyles();
  const fade = usePressFade();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, value].filter(Boolean).join(', ')}
      accessibilityState={{ expanded: open }}
      {...ariaExpanded(open)}
      onPress={onPress}
      style={(s) => [styles.row, band && styles.band, fade, divider && styles.divider, (s.pressed || isHovered(s)) && styles.pressed]}
    >
      <View style={styles.words}>
        <Text variant={band ? 'caption' : undefined} color={more ? 'accent' : 'ink'} weight={band ? 600 : more ? 500 : undefined}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="inkMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="caption" color="inkMuted" tabular>
          {value}
        </Text>
      ) : null}
      <Icon name="chevron-down" size={sizes.iconSm} color="inkMuted" style={open ? styles.up : undefined} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: ROW_MIN_HEIGHT, paddingVertical: t.space[3], paddingLeft: t.space[4], paddingRight: t.space[3] },
  band: { minHeight: t.size.targetMin, paddingVertical: t.space[2], backgroundColor: t.colors.surfaceSunken },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  words: { flex: 1, minWidth: 0 },
  up: { transform: [{ rotate: '180deg' }] },
}));
