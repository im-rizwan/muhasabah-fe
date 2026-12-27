/** The boxes of the time ahead as outlines: rows of squares, a whole number of screen pixels from one to the next. */
export interface GridSize {
  /** Boxes to a row. */
  across: number;
  /** From one box to the next, and the gap in it. Whole pixels, or the boxes would look uneven. */
  pitch: number;
  gap: number;
}

/** The largest boxes that fit: `max` is the most a box and its gap may take, `share` how much of that is gap. */
export function gridSize(width: number, across: number, pixelRatio: number, max: number, share = 0.2): GridSize {
  // The last box has no gap after it
  const fits = Math.floor((width * pixelRatio) / (across - share));
  const px = Math.max(2, Math.min(fits, Math.floor(max * pixelRatio)));
  const gap = Math.max(1, Math.round(px * share));
  const whole = across * px - gap > width * pixelRatio ? Math.max(2, px - 1) : px;
  return { across, pitch: whole / pixelRatio, gap: gap / pixelRatio };
}

export const boxSide = ({ pitch, gap }: GridSize): number => pitch - gap;
export const rowOf = ({ across }: GridSize, box: number): number => Math.floor(box / across);
export const gridWidth = ({ across, pitch, gap }: GridSize): number => across * pitch - gap;
export const gridHeight = ({ across, pitch, gap }: GridSize, boxes: number): number => (boxes > 0 ? Math.ceil(boxes / across) * pitch - gap : 0);

const n = (v: number) => String(Math.round(v * 1000) / 1000);

/**
 * The outlines of boxes `from` to `to` (not included), drawn from row `top`
 * down, their corners rounded by `r`. `inset` draws them that much smaller all
 * round, so a line along the edge stays inside the box.
 */
export function boxes(size: GridSize, from: number, to: number, top = 0, r = 0, inset = 0): string {
  const side = boxSide(size) - inset * 2;
  const c = Math.max(0, r - inset);
  const s = side - c * 2;
  const arc = (x: number, y: number) => (c ? `a${n(c)} ${n(c)} 0 0 1 ${n(x)} ${n(y)}` : '');
  const one = `h${n(s)}${arc(c, c)}v${n(s)}${arc(-c, c)}h${n(-s)}${arc(-c, -c)}v${n(-s)}${arc(c, -c)}z`;
  let d = '';
  for (let i = from; i < to; i += 1) {
    d += `M${n((i % size.across) * size.pitch + inset + c)} ${n((rowOf(size, i) - top) * size.pitch + inset)}${one}`;
  }
  return d;
}
