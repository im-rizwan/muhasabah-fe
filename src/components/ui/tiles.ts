const at = (r: number, a: number): string => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;

/**
 * Small tiles round a point, as one path: `n` diamonds between two radii, `turn`
 * of one place further round. They open round a circle as it is marked (Mark).
 */
export function tilesAround(n: number, r0: number, r1: number, width: number, turn = 0): string {
  let d = '';
  const mid = r0 + (r1 - r0) * 0.45;
  for (let i = 0; i < n; i += 1) {
    const a = -Math.PI / 2 + ((i + turn) / n) * 2 * Math.PI;
    const w = width / 2 / mid;
    d += `M${at(r0, a)}L${at(mid, a - w)}L${at(r1, a)}L${at(mid, a + w)}Z`;
  }
  return d;
}
