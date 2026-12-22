import { colors } from '@/theme';

export type Scheme = 'light' | 'dark';

const HEX = /#[0-9a-f]{6}(?:[0-9a-f]{2})?\b/gi;
const RGB = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/gi;
export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** Every colour token of a theme, as #rrggbb, but for black, which either theme can shade with. White is the light theme's alone. */
export const namesOf = (scheme: Scheme) =>
  new Map(
    Object.entries(colors[scheme])
      .flatMap(([name, value]) => coloursIn(value).map((c) => [c, name] as const))
      .filter(([c]) => c !== '#000000')
  );

export function coloursIn(value: string): string[] {
  const out = [...value.matchAll(HEX)].map((m) => m[0].slice(0, 7).toLowerCase());
  for (const m of value.matchAll(RGB)) out.push(hex((Number(m[1]) << 16) | (Number(m[2]) << 8) | Number(m[3])));
  return out;
}

/**
 * Turns the screen dark and light again with `turn`, and waits each time until nothing on it (`leftFrom`) shows
 * the theme it had. Runs as in a real app, outside React's act(): the app's own timers (asking a server that is
 * away, say) may answer meanwhile, which isn't what is being tested.
 */
export async function followsBothWays(where: string, turn: (scheme: Scheme) => void, leftFrom: (scheme: Scheme) => string[]): Promise<void> {
  // The check can see the screen's colours at all
  expect([where, leftFrom('light').length]).not.toEqual([where, 0]);
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const before = env.IS_REACT_ACT_ENVIRONMENT;
  env.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    for (const [now, was] of [['dark', 'light'], ['light', 'dark']] as const) {
      turn(now);
      const end = performance.now() + 3000;
      do await new Promise((resolve) => setTimeout(resolve, 20));
      while (leftFrom(was).length && performance.now() < end);
      expect([`${where}, turned ${now}`, leftFrom(was)]).toEqual([`${where}, turned ${now}`, []]);
    }
  } finally {
    env.IS_REACT_ACT_ENVIRONMENT = before;
  }
}
