import { colors } from '@/theme';

export type Scheme = 'light' | 'dark';

const HEX = /#[0-9a-f]{6}\b/gi;
const RGB = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/gi;
export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** Every colour token of a theme, as #rrggbb. Black and white alone say nothing about which theme drew them. */
export const namesOf = (scheme: Scheme) =>
  new Map(
    Object.entries(colors[scheme])
      .flatMap(([name, value]) => coloursIn(value).map((c) => [c, name] as const))
      .filter(([c]) => c !== '#000000' && c !== '#ffffff')
  );

export function coloursIn(value: string): string[] {
  const out = [...value.matchAll(HEX)].map((m) => m[0].toLowerCase());
  for (const m of value.matchAll(RGB)) out.push(hex((Number(m[1]) << 16) | (Number(m[2]) << 8) | Number(m[3])));
  return out;
}
