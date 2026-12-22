import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { ariaToggle } from '@/components/web/aria';
import { makeStyles } from '@/theme';
import { haptics } from '@/utils/haptics';
import { WEEK } from '../logic';

/** The seven days as circles, Monday first: which days of the week something falls on. */
export function WeekdayPicker({ days, onChange, label }: { days: readonly number[]; onChange: (days: number[]) => void; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.row} role="group" accessibilityLabel={label}>
      {WEEK.map(({ day, letter, name }) => {
        const on = days.includes(day);
        return (
          <Pressable
            key={day}
            accessibilityRole="togglebutton"
            accessibilityLabel={name}
            accessibilityState={{ checked: on }}
            {...ariaToggle(on)}
            onPress={() => {
              haptics.selection();
              onChange(on ? days.filter((d) => d !== day) : [...days, day]);
            }}
            style={styles.target}
          >
            <View style={[styles.disc, on && styles.on]}>
              <Text variant="label" align="center" maxFontSizeMultiplier={1.4} color={on ? 'onAccent' : 'inkMuted'}>
                {letter}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', justifyContent: 'space-between', maxWidth: 400 },
  // Seven share the narrowest sheet; each keeps the full height to press
  target: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: t.size.targetMin, alignItems: 'center', justifyContent: 'center' },
  disc: {
    width: 38,
    height: 38,
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.lineStrong,
    backgroundColor: t.colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  on: { backgroundColor: t.colors.accent, borderColor: t.colors.accent },
}));
