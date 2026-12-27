import { queryClient } from '@/api/query-client';
import { quranKeys, worshipApi, type QuranKept, type QuranPlace } from '@/api/worship';
import { today } from '@/features/shared/dates';
import { indexOf, verseAt } from '@/quran/places';

/** Opened this close to where they were in it, it is the same reading that goes on. */
const NEAR = 30;
/** This many seconds somewhere new make it a place of its own. A verse looked up isn't one. */
const SETTLED = 10;
/** In a reading that goes on, the verse at the top is where they are after this many seconds. */
const THERE = 2;
/** Written down at most once in so many seconds: each time is a save of the whole day. */
const APART = 5;

/** The one after the other, so a new reading has its name before it goes on. */
let line: Promise<unknown> = Promise.resolve();

/**
 * Keeps where someone is in the Quran while they read (`QuranPlace`). A tap never moves it, reading does. Going
 * somewhere else begins another place, and the one before stays to go back to.
 */
export class PlaceKeeper {
  private id: string | undefined;
  private kept = -1;
  private seconds = 0;
  private top = -1;
  private there = 0;
  private wait = 0;

  constructor(places: readonly QuranPlace[], opened: number) {
    const near = places
      .map((p) => ({ id: p.id, index: indexOf(p) }))
      .filter((p) => Math.abs(p.index - opened) <= NEAR)
      .sort((a, b) => Math.abs(a.index - opened) - Math.abs(b.index - opened))[0];
    this.id = near?.id;
  }

  /** Once a second, with the verse at the top. */
  look(top: number): void {
    this.seconds += 1;
    this.wait -= 1;
    this.there = top === this.top ? this.there + 1 : 1;
    this.top = top;
    if (this.wait <= 0) this.write();
  }
  /** They go: what isn't written down yet is now. */
  leave = (): void => this.write();

  /** They logged what they read: it goes on from there. */
  moveTo(index: number): void {
    this.seconds = SETTLED;
    this.there = THERE;
    this.top = index;
    this.write();
  }

  private write(): void {
    const { top } = this;
    if (top < 0 || top === this.kept || this.there < THERE || (!this.id && this.seconds < SETTLED)) return;
    this.kept = top;
    this.wait = APART;
    line = line
      .then(async () => {
        const place = await worshipApi.saveQuranPlace({ ...verseAt(top), date: today(), ...(this.id ? { id: this.id } : null) });
        this.id = place.id;
        queryClient.setQueryData<QuranKept>(quranKeys.kept, (old) => old && { ...old, places: [place, ...old.places.filter((p) => p.id !== place.id)] });
      })
      // Nothing to tell anyone in the middle of reading: the next verse tries again
      .catch(() => void (this.kept = -1));
  }
}
