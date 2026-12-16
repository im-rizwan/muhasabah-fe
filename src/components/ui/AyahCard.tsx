import { I18nManager, View } from 'react-native';
import { makeStyles } from '@/theme';
import { Text } from './Text';

/**
 * Text from a verified corpus only (for example Tanzil's Uthmani text and a
 * licensed translation); always name the translation. This component renders
 * exactly what it is given and never alters, truncates or generates it.
 */
export interface AyahCardProps {
  /** The verse or dua in Arabic, with full diacritics, from a verified source. */
  arabic: string;
  /** A licensed translation of it. */
  translation: string;
  /** Surah name and number:verse, e.g. "Az-Zumar 39:53". */
  reference: string;
  /** Names the translation, e.g. "Translation: Sahih International". */
  translator: string;
}

/**
 * A verse or dua presented with reverence: Arabic first in Amiri, right-aligned
 * and right-to-left; the translation in italic serif; the reference beneath.
 * Nothing else goes in the card.
 */
export function AyahCard({ arabic, translation, reference, translator }: AyahCardProps) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      {/* arabicVerse sets Amiri, 28/52 and writingDirection rtl; Text marks it as Arabic for screen readers.
          React Native swaps textAlign left and right in an RTL layout, so "right" on screen is "left" there. */}
      <Text variant="arabicVerse" align={I18nManager.isRTL ? 'left' : 'right'} selectable>
        {arabic}
      </Text>
      <Text variant="quote" selectable>
        {translation}
      </Text>
      <Text variant="caption" color="inkMuted">
        {translator ? `${reference} · ${translator}` : reference}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // .mh-ayah: space-8 above, space-6 at the sides and below, radius-lg, raised surface.
  card: {
    alignSelf: 'stretch',
    paddingTop: t.space[8],
    paddingHorizontal: t.space[6],
    paddingBottom: t.space[6],
    gap: t.space[4],
    backgroundColor: t.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: t.colors.line,
    borderRadius: t.radius.lg,
  },
}));
