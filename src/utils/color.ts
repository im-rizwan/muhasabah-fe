/**
 * Applies an opacity to a #rrggbb token, e.g. Android ripples, which the
 * platform doc tints `accent` at 12% (on surfaces) and `on-accent` at 16%
 * (on accent fills).
 */
export function withAlpha(hex: string, alpha: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match || !match[1]) return hex;
  const n = parseInt(match[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Ripple opacities from design-system/1-platforms.md (Android: Ripples). */
export const RIPPLE_ON_SURFACE = 0.12;
export const RIPPLE_ON_ACCENT = 0.16;
