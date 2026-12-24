import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';
import { surah as surahOf } from '@/ledger/catalogue';
import { arabicToShare } from '@/quran/Ayah';
import { refText, type VerseRef } from '@/quran/places';
import { pieces } from '@/quran/text';
import type { Quran } from '@/quran/useQuran';

/** "Al-An'am 6:103" */
export const verseName = (ref: VerseRef): string => `${surahOf(ref.surah)?.name ?? 'Surah'} ${refText(ref)}`;

/**
 * A verse to pass on: the Arabic, the translation word for word with the footnotes its marks point to, and where both are
 * from. The publisher allows it unchanged and named, so nothing is left out, whatever the length.
 */
export function verseToShare({ texts, translation }: Quran, ref: VerseRef): string {
  const words = translation.verses(ref.surah)[ref.verse - 1]!;
  const notes = pieces(words).flatMap((p) => ('note' in p ? [`[${p.note}] ${translation.note(p.note) ?? ''}`] : []));
  const { language, by, version, from } = translation.credit;
  return [arabicToShare(texts, ref), words, ...(notes.length ? [notes.join('\n')] : []), `${verseName(ref)}\n${language} translation, ${by}, ${version} · ${from}`].join('\n\n');
}

export const copyText = (text: string): Promise<boolean> => Clipboard.setStringAsync(text).then(() => true, () => false);

/** The phone's own way to pass something on. A browser without one: it's copied instead, and `false` says so. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (Platform.OS === 'web' && typeof navigator.share !== 'function') return (await copyText(text)) ? 'copied' : 'failed';
  try {
    await Share.share({ message: text });
    return 'shared';
  } catch {
    // Closed without choosing where to: a browser calls that an error
    return 'shared';
  }
}
