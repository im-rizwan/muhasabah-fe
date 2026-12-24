import type { Href } from 'expo-router';
import type { VerseRef } from '@/quran/places';

export const CHOOSE_HREF = '/quran/choose' as const;
export const SEARCH_HREF = '/quran/search' as const;

let opened = 0;
/** The reader at a verse. `n` tells two openings of the same verse apart, so choosing it again goes back to it. */
export const readHref = ({ surah, verse }: VerseRef) => ({ pathname: '/quran/read', params: { surah: String(surah), verse: String(verse), n: String(++opened) } }) satisfies Href;
export const searchHref = (q: string) => ({ pathname: SEARCH_HREF, params: { q } }) satisfies Href;
