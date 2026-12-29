/**
 * When the page under a finger last moved. A finger that comes down on a page
 * which is still running on stops it, and means nothing by where it landed.
 */
let last = 0;
/** The phone says when a page begins to run on by itself and when it has stopped; a browser doesn't. */
let runs = false;
let stopped = 0;

/** For the page: all of it goes on the ScrollView. */
export const PAGE_MOVES = {
  scrollEventThrottle: 16,
  onScroll: () => {
    last = Date.now();
  },
  onMomentumScrollBegin: () => {
    runs = true;
    last = Date.now();
  },
  onMomentumScrollEnd: () => {
    runs = false;
    stopped = Date.now();
  },
};

/** Scrolling is told of every frame or two, later on a busy phone. */
const STILL_MS = 200;
/** A phone that never says that it stopped is not believed for longer than this. */
const RUNS_MS = 800;

/**
 * Whether it was still moving when the finger came down, at `t` (Date.now). A
 * busy phone tells of it only after that, so a later word counts as well:
 * nothing moves the page under a finger that only taps.
 */
export const pageRan = (t: number): boolean => t - last < STILL_MS || t < stopped || (runs && t - last < RUNS_MS);
