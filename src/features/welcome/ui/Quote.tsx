import { View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import type { Sacred } from '../sacred';

export interface QuoteProps {
  of: Sacred;
}

/** A verse or hadith in translation, in its published words, with where it is from. */
export function Quote({ of }: QuoteProps) {
  const styles = useStyles();
  return (
    <View style={styles.quote}>
      <Text variant="quote" selectable>
        {of.text}
      </Text>
      {of.note ? (
        <Text variant="caption" color="inkMuted">
          {`Translator’s note on “${of.note.on}”: ${of.note.text}`}
        </Text>
      ) : null}
      <Text variant="caption" color="inkMuted">
        {of.reference}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  quote: { alignSelf: 'stretch', gap: t.space[2], borderStartWidth: 2, borderStartColor: t.colors.accent, paddingStart: t.space[4] },
}));
