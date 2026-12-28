import { z } from 'zod';
import type { Day } from '@/features/shared/dates';
import { indexOf, isVerse, parseRef, refText, type VerseRef } from '@/quran/places';
import type { EntryOf, KeptKey } from '../ledger';
import { ok, route, wrong, type Route } from './answers';
import * as is from './checks';
import type { Desk } from './desk';

/**
 * What a person keeps in the Quran beside what they log: where they were, the
 * verses they marked and what they wrote about one. It is on the day it was
 * done, in that day's record, and none of it counts as something done that day.
 */

/** Where someone is. It changes with every verse, so it is never sent by itself (sync.ts, `resting`). */
export const PLACE = '/quran/place';
/** Long enough for a page of thoughts, and short enough that no day outgrows its box because of one. */
export const LONGEST_NOTE = 2000;
/** Readings begun on one day. After that the one left longest ago gives its place to a new one. */
const MOST_PLACES = 5;

const byVerse = z.object({
  verse: z.string().transform((v, ctx): VerseRef => {
    const ref = parseRef(v);
    if (!ref) ctx.addIssue({ code: 'custom', message: 'There is no such verse' });
    return ref ?? { surah: 1, verse: 1 };
  }),
});
const text = z
  .string()
  .max(LONGEST_NOTE, `A note can be ${LONGEST_NOTE} characters long`)
  .transform((v) => v.trim());

export function quranRoutes({ ledger, now, newId }: Desk): Route[] {
  type Found<K extends KeptKey> = { day: Day; entry: EntryOf<K> };
  const on = <K extends 'marks' | 'verseNotes'>(key: K, ref: VerseRef): Found<K>[] =>
    ledger
      .entries(key)
      .filter(({ entry }) => entry.surah === ref.surah && entry.verse === ref.verse)
      .sort((a, b) => a.entry.at - b.entry.at);
  /** One for each verse. Two devices can each have made one before they heard of each other. */
  const oneEach = <K extends 'marks' | 'verseNotes'>(key: K): Found<K>[][] => {
    const verses = new Map<number, Found<K>[]>();
    for (const found of ledger.entries(key)) {
      const at = indexOf(found.entry);
      verses.set(at, [...(verses.get(at) ?? []), found]);
    }
    return [...verses.values()].map((same) => same.sort((a, b) => a.entry.at - b.entry.at)).sort((a, b) => b[0]!.entry.at - a[0]!.entry.at);
  };
  const first = ([{ day, entry }]: Found<'marks' | 'verseNotes'>[]) => ({ surah: entry.surah, verse: entry.verse, date: day, at: entry.at });
  const placeOf = ({ day, entry }: Found<'place'>) => ({ id: entry.id, surah: entry.surah, verse: entry.verse, date: day, changed: entry.changed });
  const places = () => ledger.entries('place').sort((a, b) => b.entry.changed - a.entry.changed);
  const kept = () => ({
    places: places().map(placeOf),
    marks: oneEach('marks').map(first),
    // Written on two devices, both stay to be read
    notes: oneEach('verseNotes').map((same) => ({ ...first(same), text: same.map((f) => f.entry.notes ?? '').join('\n\n') })),
  });

  return [
    route('GET /quran/kept', {}, () => ok(kept(), 'Quran places, bookmarks and notes retrieved successfully')),
    route('PUT /quran/place', { body: z.object({ surah: z.number(), verse: z.number(), date: is.loggedDay, id: is.id.optional() }) }, ({ body: { surah, verse, date, id } }) => {
      if (!isVerse({ surah, verse })) throw wrong('There is no such verse');
      const at = now();
      const goesOn = id ? ledger.find('place', id) : null;
      // It goes along to the day it is read on, and never back to an earlier one
      const day = goesOn && goesOn.day > date ? goesOn.day : date;
      const last = places()[0];
      if (goesOn && last?.entry.id === id && goesOn.day === day && goesOn.entry.surah === surah && goesOn.entry.verse === verse) return ok(placeOf(goesOn), 'Place saved');
      const today = goesOn ? [] : places().filter((p) => p.day === date);
      const was = goesOn?.entry ?? (today.length >= MOST_PLACES ? today[today.length - 1]!.entry : { id: newId(), at });
      ledger.write('place', day, { ...was, surah, verse, changed: at });
      return ok(placeOf(ledger.find('place', was.id)!), 'Place saved');
    }),
    route('PUT /quran/marks/{verse}', { path: byVerse, body: z.object({ on: z.boolean(), date: is.loggedDay }) }, ({ path, body }) => {
      const ref = path.verse as unknown as VerseRef;
      const at = now();
      const there = on('marks', ref);
      if (!body.on) for (const { entry } of there) ledger.remove('marks', entry.id, at);
      else if (!there.length) ledger.write('marks', body.date, { id: newId(), at, changed: at, ...ref });
      return ok(kept(), `Bookmark on ${refText(ref)} saved`);
    }),
    route('PUT /quran/notes/{verse}', { path: byVerse, body: z.object({ text, date: is.loggedDay }) }, ({ path, body }) => {
      const ref = path.verse as unknown as VerseRef;
      const at = now();
      const [mine, ...others] = on('verseNotes', ref);
      // What was in the others is in the text that comes back: they were shown together
      for (const { entry } of body.text ? others : mine ? [mine, ...others] : []) ledger.remove('verseNotes', entry.id, at);
      if (body.text) ledger.write('verseNotes', mine?.day ?? body.date, { ...(mine?.entry ?? { id: newId(), at, ...ref }), notes: body.text, changed: at });
      return ok(kept(), `Note on ${refText(ref)} saved`);
    }),
  ];
}
