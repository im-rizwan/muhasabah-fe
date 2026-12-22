import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { RhythmCell, type PresenceLevel } from '@/components/ui/RhythmCalendar';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { SHADE_WORDS } from '../shades';

const SHADE_AREAS = ['Or not logged yet', '1 or 2 areas', '3 or 4 areas', '5 or 6 areas', '7 areas or more'];
const SWATCH = 24;

/** RH-Shades: what each shade means. It isn't a score. */
export function ShadesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  return (
    <Sheet
      visible={visible}
      title="How the shades work"
      onClose={onClose}
      actions={
        <Button variant="primary" size="lg" block onPress={onClose}>
          Got it
        </Button>
      }
    >
      <Text>Each square is one day. It gets deeper the more areas you logged something in. It isn’t a score, and a quiet day is just a quiet day.</Text>
      <View>
        {SHADE_WORDS.map((word, level) => (
          <View key={word} style={styles.row} accessible accessibilityLabel={`${word}: ${SHADE_AREAS[level]}`}>
            <RhythmCell level={level as PresenceLevel} size={SWATCH} />
            <View style={styles.text}>
              <Text variant="label">{word}</Text>
              <Text variant="caption" color="inkMuted">
                {SHADE_AREAS[level]}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <Text variant="caption" color="inkMuted">
        The areas are prayer, Quran, dhikr, fasts, giving, study, skills, health and tasks.
      </Text>
      <Text variant="caption" color="inkMuted">
        With your routine, or a few things chosen, the deepest shade is a day with all of them. With prayer alone, it is a day with all five.
      </Text>
      <Text variant="caption" color="inkMuted">
        Outlined squares are days still ahead, or from before you began.
      </Text>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.targetMin },
  text: { flex: 1 },
}));
