import { createContext, useContext } from 'react';
import type { Href } from 'expo-router';
import type { VerseRef } from '@/quran/places';
import { CHOOSE_HREF, QURAN_HOME, readHref, searchHref } from './routes';

/**
 * The Quran can be read without signing in, too: after months away someone
 * may have no password at hand, or no signal. The same screens then lead to
 * each other under /open, and `kept` is false: nothing of the person's is read
 * or written there. No place, bookmarks or notes are shown, a verse can only be
 * copied and shared, and nothing read is offered to be logged.
 */
export interface QuranWays {
  kept: boolean;
  /** Where the reader goes back to when there is nothing behind it. */
  home: Href;
  choose: Href;
  /** Where choosing goes back to when there is nothing behind it. */
  out: Href;
  read: (at: VerseRef) => Href;
  search: (words: string) => Href;
}

const SIGNED_IN: QuranWays = { kept: true, home: QURAN_HOME, choose: CHOOSE_HREF, out: QURAN_HOME, read: readHref, search: searchHref };

const open = (href: string) => href.replace(/^\/quran\//, '/open/') as Href;
export const OPEN_QURAN_HREF = '/open/quran' as const;
export const WITHOUT_ACCOUNT: QuranWays = {
  kept: false,
  home: OPEN_QURAN_HREF,
  choose: OPEN_QURAN_HREF,
  out: '/',
  read: (at) => open(readHref(at)),
  search: (words) => open(searchHref(words)),
};

export const QuranWaysContext = createContext<QuranWays>(SIGNED_IN);
export const useQuranWays = (): QuranWays => useContext(QuranWaysContext);
