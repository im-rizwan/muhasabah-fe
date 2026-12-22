/**
 * Thousands of boxes drawn as a few shapes: each stretch of days is one
 * filled outline, and the gaps between the boxes are lines over it in the
 * colour behind. A path for every box would hold half a million characters.
 */
export interface GridSize {
  /** Boxes to a row. */
  across: number;
  /** From one box to the next, and the gap in it. Whole pixels, or the boxes would look uneven. */
  pitch: number;
  gap: number;
}

export function gridSize(width: number, across: number, pixelRatio: number, max: number): GridSize {
  const px = Math.max(2, Math.min(Math.floor((width * pixelRatio) / across), Math.floor(max * pixelRatio)));
  return { across, pitch: px / pixelRatio, gap: Math.max(1, Math.round(px * 0.2)) / pixelRatio };
}

export const gridWidth = ({ across, pitch, gap }: GridSize): number => across * pitch - gap;
export const gridHeight = ({ across, pitch, gap }: GridSize, boxes: number): number => Math.ceil(boxes / across) * pitch - gap;

/** The outline round boxes `from` to `to` (not included), row by row. */
export function stretch({ across, pitch }: GridSize, from: number, to: number): string {
  if (to <= from) return '';
  const rect = (x0: number, x1: number, y0: number, y1: number) => (x1 > x0 && y1 > y0 ? `M${x0 * pitch} ${y0 * pitch}H${x1 * pitch}V${y1 * pitch}H${x0 * pitch}z` : '');
  const [r0, c0] = [Math.floor(from / across), from % across];
  const [r1, c1] = [Math.floor(to / across), to % across];
  if (r0 === r1) return rect(c0, c1, r0, r0 + 1);
  // What is left of the first row, the whole rows, the start of the last one
  return rect(c0, across, r0, r0 + 1) + rect(0, across, r0 + 1, r1) + rect(0, c1, r1, r1 + 1);
}

/** The lines between the boxes. */
export function gaps(size: GridSize, boxes: number): string {
  const { across, pitch, gap } = size;
  const rows = Math.ceil(boxes / across);
  const [w, h] = [across * pitch, rows * pitch];
  let d = '';
  for (let c = 1; c <= across; c += 1) d += `M${c * pitch - gap} 0h${gap}v${h}h${-gap}z`;
  for (let r = 1; r <= rows; r += 1) d += `M0 ${r * pitch - gap}h${w}v${gap}h${-w}z`;
  return d;
}

/** The middle of a box. */
export function centreOf({ across, pitch, gap }: GridSize, box: number): { x: number; y: number } {
  const half = (pitch - gap) / 2;
  return { x: (box % across) * pitch + half, y: Math.floor(box / across) * pitch + half };
}
