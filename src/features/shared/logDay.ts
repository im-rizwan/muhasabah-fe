import type { Href } from 'expo-router';
import { fromDay, toDay, type Day } from './dates';
import { canLogOn } from './dayOne';

const isDay = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v) && toDay(fromDay(v)) === v;

/**
 * The day a log form opened from elsewhere is for, carried in its link
 * (`/worship?section=quran&log=1&day=2026-12-12`), so it holds however long
 * the form takes to open (a cold server can take a minute).
 */
export const withDay = (href: Href, day: Day): Href => `${String(href)}&day=${day}` as Href;

/** The link's day when it is one that can still be logged on; otherwise the form starts on today. */
export const dayAsked = (param: unknown): Day | undefined => (typeof param === 'string' && isDay(param) && canLogOn(param) ? param : undefined);
