import { Coordinates, Qibla } from 'adhan';

/**
 * Which way the Qibla is, from a place on earth, and how to say it. Degrees run clockwise from true north, as on a map:
 * north 0, east 90, south 180, west 270. Nothing here knows about phones.
 */
export interface Place {
  latitude: number;
  longitude: number;
}

/** The Kaaba, the same point `adhan` measures to. */
export const KAABA: Place = { latitude: 21.4225241, longitude: 39.8261818 };

/** Any angle as 0 up to 360. */
export const turnOf = (degrees: number): number => ((degrees % 360) + 360) % 360;

/** The shortest way from one direction to another: right is above 0, left below, and right behind is 180. */
export function between(from: number, to: number): number {
  const t = turnOf(to - from);
  return t > 180 ? t - 360 : t;
}

export const qiblaFrom = ({ latitude, longitude }: Place): number => turnOf(Qibla(new Coordinates(latitude, longitude)));

const EARTH_M = 6371008.8;
const rad = Math.PI / 180;

/** Metres to the Kaaba, over the ground. */
export function metresToKaaba({ latitude, longitude }: Place): number {
  const h =
    Math.sin(((KAABA.latitude - latitude) * rad) / 2) ** 2 +
    Math.cos(latitude * rad) * Math.cos(KAABA.latitude * rad) * Math.sin(((KAABA.longitude - longitude) * rad) / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A saved city is one point; the person may be anywhere in it or just outside. */
export const CITY_M = 15_000;
/** More than this many degrees wrong is no direction to pray in. */
const FAIR_DEGREES = 5;

/**
 * Whether a place known to within `metres` is too near the Kaaba to give a direction: from a point that may be that far
 * off, the direction may be more than a few degrees wrong. From far away a whole city makes no difference.
 */
export function tooNear(place: Place, metres: number): boolean {
  const away = metresToKaaba(place);
  return away <= metres || Math.asin(metres / away) > FAIR_DEGREES * rad;
}

const WINDS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'] as const;
const wind = (eighth: number) => WINDS[(eighth + 8) % 8]!;

/** "a little north of west", for someone without a compass. */
export function inWords(bearing: number): string {
  const quarter = Math.round(turnOf(bearing) / 90) * 2;
  const off = between(quarter * 45, bearing);
  const size = Math.abs(off);
  const side = Math.sign(off);
  if (size <= 3) return wind(quarter);
  if (size <= 18) return `a little ${wind(quarter + side * 2)} of ${wind(quarter)}`;
  if (size <= 33) return `between ${wind(quarter)} and ${wind(quarter + side)}`;
  return wind(quarter + side);
}

export const inDegrees = (bearing: number): string => `${Math.round(turnOf(bearing)) % 360}°`;

/** How to find it from north or south, for someone who knows where those are. */
export function howToTurn(bearing: number): string {
  const b = turnOf(bearing);
  const base = b < 90 || b > 270 ? 0 : 180;
  const turn = between(base, b);
  const size = Math.abs(turn);
  const face = wind(base / 45);
  const to = b < 180 ? 'east' : 'west';
  if (size <= 3) return `Face ${face}.`;
  if (size >= 87) return `Face ${to}.`;
  const go = `Face ${face}, then turn ${turn > 0 ? 'right' : 'left'}`;
  if (size <= 18) return `${go}, only a little.`;
  if (size < 40) return `${go}, a little less than halfway to ${to}.`;
  if (size <= 50) return `${go} until you’re halfway to ${to}.`;
  if (size < 72) return `${go}, a little more than halfway to ${to}.`;
  return `${go} until you’re almost facing ${to}. Stop a little before it.`;
}

/** What to do now, from how far there is still to turn. */
export type Turn = 'right' | 'left' | 'facing';

// Facing begins within 5 degrees and ends beyond 8, so a hand that trembles doesn't switch it on and off. Straight
// behind, both ways are as long: the way already said stays until the other is clearly shorter.
const FACING_IN = 5;
const FACING_OUT = 8;
const BEHIND = 165;

export function turnNow(toGo: number, before: Turn | null): Turn {
  const size = Math.abs(toGo);
  if (size <= (before === 'facing' ? FACING_OUT : FACING_IN)) return 'facing';
  if (size >= BEHIND && (before === 'left' || before === 'right')) return before;
  return toGo > 0 ? 'right' : 'left';
}

/** Degrees still to turn in the direction already given, which straight behind may be a little over half a circle. */
export const leftToTurn = (toGo: number, turn: Turn): number =>
  turn === 'facing' ? 0 : Math.round((turn === 'right') === toGo > 0 ? Math.abs(toGo) : 360 - Math.abs(toGo));
