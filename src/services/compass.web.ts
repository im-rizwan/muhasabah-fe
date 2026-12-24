/** Browsers have no compass that says how good it is, and most computers have none at all: the web gives the direction in words. */
export type { CompassHandlers, Reading } from './compass';

export const COMPASS_NEEDS_PERMISSION: boolean = false;
export const HAS_COMPASS: boolean = false;

export const startCompass = (): (() => void) => () => undefined;
