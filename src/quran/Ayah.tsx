import { memo } from 'react';
import { I18nManager, Platform, Text, type TextStyle } from 'react-native';
import { makeStyles } from '@/theme';
import { QURAN_FONT } from './font';
import { SURAH_COUNT, versesIn, type VerseRef } from './places';
import type { QuranTexts } from './text';

/**
 * The only place that draws the Quran's Arabic: whole verses, as they are in the text, in the font made for them. It takes
 * no words and no font from outside, so nothing else can be shown as a verse, and no verse in another font.
 */
export interface ArabicSize {
  fontSize: number;
  lineHeight: number;
}

// The reader has its own sizes, up to 40. The phone's text size enlarges them further, and this far keeps two words on a line
const MAX_SCALE = 1.5;

/** A screen reader takes its Arabic voice. */
const IN_ARABIC: object = Platform.OS === 'web' ? { lang: 'ar', dir: 'rtl' } : { accessibilityLanguage: 'ar' };

const base = (size: ArabicSize): TextStyle => ({
  fontFamily: QURAN_FONT,
  fontSize: size.fontSize,
  lineHeight: size.lineHeight,
  writingDirection: 'rtl',
});
// React Native swaps left and right where the phone itself reads from the right
const RIGHT = I18nManager.isRTL ? 'left' : 'right';

/** One verse, with its number in the text's own marker at the end. */
export const Ayah = memo(function Ayah({ texts, surah, verse, size }: { texts: QuranTexts; size: ArabicSize } & VerseRef) {
  const styles = useStyles();
  return (
    <Text {...IN_ARABIC} maxFontSizeMultiplier={MAX_SCALE} style={[styles.ink, base(size), { textAlign: RIGHT }]}>
      {texts.arabic(surah)[verse - 1]}
    </Text>
  );
});

/** Verses of one surah one after another, as on a page. A press on one gives its number. */
export const AyahRun = memo(function AyahRun({ texts, surah, from, to, size, chosen, onPress }: { texts: QuranTexts; surah: number; from: number; to: number; size: ArabicSize; chosen?: number | null; onPress: (verse: number) => void }) {
  const styles = useStyles();
  return (
    <Text {...IN_ARABIC} maxFontSizeMultiplier={MAX_SCALE} style={[styles.ink, base(size), styles.run]}>
      {texts
        .arabic(surah)
        .slice(from - 1, to)
        .map((words, i) => (
          <Text key={from + i} onPress={() => onPress(from + i)} suppressHighlighting style={chosen === from + i ? styles.chosen : undefined}>
            {i ? ` ${words}` : words}
          </Text>
        ))}
    </Text>
  );
});

/** At-Tawbah alone has none before it, and in Al-Fatihah it is the first verse itself. */
export const opensWithBismillah = (surah: number): boolean => surah !== 1 && surah !== 9 && surah <= SURAH_COUNT;

/** The words a surah opens with: Al-Fatihah's first verse without its number, from the same text. */
export function Bismillah({ texts, size }: { texts: QuranTexts; size: ArabicSize }) {
  const styles = useStyles();
  return (
    <Text {...IN_ARABIC} maxFontSizeMultiplier={MAX_SCALE} style={[styles.ink, base(size), styles.centre]}>
      {withoutNumber(texts.arabic(1)[0]!)}
    </Text>
  );
}

/** A verse's own words: its number is drawn with this font alone, and elsewhere is only a digit. */
const withoutNumber = (verse: string): string => verse.replace(/\u00a0[٠-٩]+$/, '');

/** For the clipboard and for sharing, where another app chooses the font: the words, with their number in brackets of their own. */
export function arabicToShare(texts: QuranTexts, { surah, verse }: VerseRef): string {
  if (verse < 1 || verse > versesIn(surah)) return '';
  return withoutNumber(texts.arabic(surah)[verse - 1]!);
}

const useStyles = makeStyles((t) => ({
  ink: { color: t.colors.ink },
  run: { textAlign: 'justify' },
  centre: { textAlign: 'center' },
  chosen: { backgroundColor: t.colors.accentSoft },
}));
