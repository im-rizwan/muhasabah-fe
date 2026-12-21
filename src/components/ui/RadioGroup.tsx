import { Pressable, View } from 'react-native';
import { fontFace, makeStyles, useTheme } from '@/theme';
import { RIPPLE_ON_SURFACE, withAlpha } from '@/utils/color';
import { Text } from './Text';
import { ariaChecked, arrowKeys } from '@/components/web/aria';

export interface RadioOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  /** A quiet trailing note, e.g. "Suggested". */
  meta?: string;
}

export interface RadioGroupProps<T extends string> {
  options: RadioOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** Accessible group name. */
  label: string;
}

// .mh-radio__row: 56px rows. __dot: 22px, 1.5px ring; selected fills a 7px ring.
const ROW_MIN_HEIGHT = 56;
const DOT = 22;
const DOT_RING = 1.5;
const DOT_RING_ON = 7;
// .mh-radio__label: 16/22.
const LABEL_TEXT = 16;
const LABEL_LINE = 22;

/** One choice from a short list, as full-width rows with optional descriptions. */
export function RadioGroup<T extends string>({ options, value, onChange, label }: RadioGroupProps<T>) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.group} {...arrowKeys('radio')}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            {...ariaChecked(on)}
            accessibilityLabel={[o.label, o.description, o.meta].filter(Boolean).join(', ')}
            onPress={() => onChange(o.value)}
            android_ripple={{ color: withAlpha(theme.colors.accent, RIPPLE_ON_SURFACE) }}
            style={[styles.row, i > 0 && styles.divider, on && styles.rowOn]}
          >
            <View style={[styles.dot, on && styles.dotOn]} />
            <View style={styles.text}>
              <Text style={[styles.label, on && styles.labelOn]}>{o.label}</Text>
              {o.description ? (
                <Text variant="caption" color={on ? 'accentInk' : 'inkMuted'}>
                  {o.description}
                </Text>
              ) : null}
            </View>
            {o.meta ? (
              <Text variant="caption" color="inkMuted">
                {o.meta}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  group: {
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.line,
    borderRadius: t.radius.md,
    overflow: 'hidden',
    alignSelf: 'stretch',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: ROW_MIN_HEIGHT,
    paddingVertical: t.space[3],
    paddingHorizontal: t.space[4],
  },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  rowOn: { backgroundColor: t.colors.accentSoft },
  dot: {
    flexShrink: 0,
    width: DOT,
    height: DOT,
    borderRadius: t.radius.full,
    borderWidth: DOT_RING,
    borderColor: t.colors.lineStrong,
    backgroundColor: t.colors.surfaceRaised,
  },
  dotOn: { borderWidth: DOT_RING_ON, borderColor: t.colors.accent },
  text: { flex: 1, minWidth: 0 },
  label: { fontSize: LABEL_TEXT, lineHeight: LABEL_LINE, color: t.colors.ink },
  labelOn: { fontFamily: fontFace('sans', 600), color: t.colors.accentInk },
}));
