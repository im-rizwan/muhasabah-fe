import { queryClient } from '@/api/query-client';
import { quranKeys, worshipApi, type QuranKept, type QuranPlace } from '@/api/worship';
import { today } from '@/features/shared/dates';
import { indexOf, verseAt } from '@/quran/places';

/** This close to where they were, it is the same reading that goes on. */
const NEAR = 30;
/** Somewhere else in the Quran it becomes the place after so long, in ms, or when they leave there. On the way it isn't one. */
const RESTED = 2_000;
/** Written down at most this often, in ms: each time is a save of the whole day. */
const APART = 5_000;

/** The one after the other, so a new reading has its name before it goes on. */
let line: Promise<unknown> = Promise.resolve();
/** The names that new places got, by what they were called until then. */
const named = new Map<string, string>();
let news = 0;

const nearest = (places: readonly { id: string; index: number }[], to: number): string | undefined =>
  places.filter((p) => Math.abs(p.index - to) <= NEAR).sort((a, b) => Math.abs(a.index - to) - Math.abs(b.index - to))[0]?.id;

/**
 * Keeps where someone is in the Quran while they read (`QuranPlace`): the verse that `Reading` says they are at, the
 * same that the marks on the page show. A verse opened and left again moves nothing. Going somewhere else begins
 * another place, and the one before stays to go back to.
 */
export class PlaceKeeper {
  private readonly places: { id: string; index: number }[];
  private id: string | undefined;
  /** Something was read at this place, so it isn't taken along to another. */
  private rooted: boolean;
  private kept = -1;
  private now: number;
  private since = Date.now();
  private written = 0;
  private begun = false;
  private verses: number;

  constructor(places: readonly QuranPlace[], private readonly opened: number, verses = 0) {
    this.verses = verses;
    this.places = places.map((p) => ({ id: p.id, index: indexOf(p) }));
    this.now = opened;
    this.id = nearest(this.places, opened);
    this.rooted = !!this.id;
    if (this.places.some((p) => p.id === this.id && p.index === opened)) this.kept = opened;
  }

  /** The verse they are at, whenever it is looked at. `verses`: how many were read in this visit so far. `moved`: the
   *  page isn't where it opened any more, also within one long verse. */
  look(index: number, verses: number, moved: boolean): void {
    const read = verses > this.verses;
    this.verses = verses;
    if (index !== this.now) {
      this.now = index;
      this.since = Date.now();
    }
    if (index !== this.opened || read || moved) this.begun = true;
    if (read && !this.far()) this.rooted = true;
    if (Date.now() - this.written >= APART) this.write(false);
  }
  /** They go: what isn't written down yet is now, and the next screen knows at once. */
  leave = (): void => this.write(true);

  /** They logged what they read: it goes on from there. */
  moveTo(index: number): void {
    this.begun = true;
    this.now = index;
    this.write(true);
  }

  private far = (): boolean => this.kept >= 0 && Math.abs(this.now - this.kept) > NEAR;

  private write(leaving: boolean): void {
    const index = this.now;
    if (!this.begun || index === this.kept) return;
    if (this.far()) {
      const before = nearest(this.places.filter((p) => p.id !== this.id), index);
      if (this.rooted || before) {
        if (!leaving && Date.now() - this.since < RESTED) return;
        // Where they were stays as it was, and this is a place of its own, or one they had here before
        this.id = before;
        this.rooted = !!before;
      }
    }
    this.id ??= `new-${++news}`;
    const { id } = this;
    const was = this.kept;
    this.kept = index;
    this.written = Date.now();
    this.places.splice(0, this.places.length, { id, index }, ...this.places.filter((p) => p.id !== id));
    const show = (place: QuranPlace, old = place.id) =>
      queryClient.setQueryData<QuranKept>(quranKeys.kept, (all) => all && { ...all, places: [place, ...all.places.filter((p) => p.id !== place.id && p.id !== old)] });
    const place = { ...verseAt(index), date: today() };
    show({ ...place, id: named.get(id) ?? id, changed: Date.now() });
    line = line
      .then(async () => {
        const known = named.get(id) ?? (id.startsWith('new-') ? undefined : id);
        const saved = await worshipApi.saveQuranPlace({ ...place, ...(known ? { id: known } : null) });
        named.set(id, saved.id);
        // Another verse may be shown by now
        if (this.kept === index) show(saved, id);
      })
      // Nothing to tell anyone in the middle of reading: the next look tries again
      .catch(() => {
        if (this.kept === index) this.kept = was;
      });
  }
}
