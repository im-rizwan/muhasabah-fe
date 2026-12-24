import type { Href } from 'expo-router';
import { parseRef, refText, type VerseRef } from '@/quran/places';

export const QURAN_HOME = '/worship?section=quran' as const;
export const CHOOSE_HREF = '/quran/choose' as const;
export const SEARCH_HREF = '/quran/search' as const;
export const BOOKMARKS_HREF = '/quran/bookmarks' as const;

/*
 * What someone reads and looks for stands after the # of an address. A browser never sends that part anywhere, so a page
 * that is loaded again doesn't tell the web host which verse it was, or which words. The address bar doesn't show it
 * either (features/web/quiet-address.web.ts).
 */
let opened = 0;
/** The reader at a verse: "/quran/read#67:13.4". The last number tells two openings of a verse apart, so choosing it again goes back to it. */
export const readHref = (ref: VerseRef) => `/quran/read#${refText(ref)}.${++opened}` satisfies Href;
export const searchHref = (q: string) => `${SEARCH_HREF}#${encodeURIComponent(q)}` satisfies Href;

/** The verse of such an address; null when it names none. */
export const verseOf = (hash: string | undefined): VerseRef | null => parseRef((hash ?? '').replace(/\.\d+$/, ''));
export function wordsOf(hash: string | undefined): string {
  try {
    return decodeURIComponent(hash ?? '');
  } catch {
    return '';
  }
}
