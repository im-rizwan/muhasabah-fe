import { cellAt, CELLS, dayUnder, drawZoom, MONTH_BOTTOM, MONTH_TOP, newZoom, pinchEnd, pinchMove, pinchStart, stepZoom, zoomTo, type CellKind, type ZoomPlan } from '../day-zoom';

const WIDTH = 340;
/** The last of them; they came in the middle of the first week. */
const TODAY = 34;
const plan = (more: Partial<ZoomPlan> = {}): ZoomPlan => ({
  width: WIDTH,
  kinds: Array.from({ length: CELLS }, (_, k): CellKind => (k < 3 ? 'before' : 'past')),
  shown: TODAY,
  calm: false,
  ...more,
});
const settle = (s: ReturnType<typeof newZoom>, p = plan()) => {
  let n = 0;
  while (stepZoom(s, p, 0.016)) if ((n += 1) > 400) throw new Error('it never comes to rest');
  return n;
};

it('the day fills the bar at 0, the seven of its week share it at 1, and all weeks have room at 2', () => {
  expect(cellAt(0, TODAY, TODAY, WIDTH)).toMatchObject({ x: 0, w: WIDTH });
  const week = Array.from({ length: 7 }, (_, c) => cellAt(1, 28 + c, TODAY, WIDTH));
  expect(week[0]!.x).toBeCloseTo(0);
  expect(week[6]!.x + week[6]!.w).toBeCloseTo(WIDTH);
  for (const [i, c] of week.slice(1).entries()) expect(c.x - week[i]!.x - week[i]!.w).toBeCloseTo(7);
  const all = Array.from({ length: CELLS }, (_, k) => cellAt(2, k, TODAY, WIDTH));
  expect(Math.min(...all.map((c) => c.y))).toBeGreaterThanOrEqual(MONTH_TOP);
  expect(Math.max(...all.map((c) => c.y + c.h))).toBeLessThanOrEqual(MONTH_BOTTOM);
  // Rows never touch, and a finger has 35 from one to the next
  expect(all[7]!.y - all[0]!.y).toBeGreaterThanOrEqual(35);
});

it('never jumps: a small step of the camera is a small step of every day, wherever it opens', () => {
  for (const at of [3, 12, TODAY]) {
    for (let k = 0; k < CELLS; k += 1) {
      let was = cellAt(0, k, at, WIDTH);
      for (let z = 0.01; z <= 2; z += 0.01) {
        const now = cellAt(z, k, at, WIDTH);
        expect(Math.max(Math.abs(now.x - was.x), Math.abs(now.y - was.y), Math.abs(now.w - was.w), Math.abs(now.h - was.h))).toBeLessThan(22);
        was = now;
      }
    }
  }
});

it('a pinch follows the fingers and goes on to the step it was meant for; a slip of them is nothing', () => {
  const p = plan();
  const s = newZoom();
  pinchStart(s, p, 170, 54);
  pinchMove(s, 0.93);
  expect(pinchEnd(s)).toBe(0);
  settle(s);
  pinchStart(s, p, 170, 54);
  pinchMove(s, 0.6);
  expect(s.z).toBeGreaterThan(0.7);
  expect(pinchEnd(s)).toBe(1);
  settle(s);
  expect(s.z).toBe(1);
  // All the way in one go
  pinchStart(s, p, 170, 54);
  pinchMove(s, 0.35);
  expect(s.z).toBeLessThanOrEqual(2.14);
  expect(pinchEnd(s)).toBe(2);
  settle(s);
});

it('opening two fingers over a day goes into that day', () => {
  const p = plan();
  const s = newZoom();
  zoomTo(s, 1, TODAY);
  settle(s);
  const monday = cellAt(1, 28, TODAY, WIDTH);
  pinchStart(s, p, monday.x + monday.w / 2, 54);
  pinchMove(s, 2.2);
  expect(pinchEnd(s)).toBe(0);
  expect(s.at).toBe(28);
  settle(s);
  expect(s.on[28]).toBe(0);
});

it('a finger is on the nearest day, and never on one before they were here', () => {
  const p = plan();
  for (let k = 0; k < CELLS; k += 1) {
    const c = cellAt(2, k, TODAY, WIDTH);
    const under = dayUnder(2, p, TODAY, c.x + c.w / 2, c.y + c.h / 2);
    if (p.kinds[k] === 'past') expect(under).toBe(k);
    else expect(p.kinds[under]).toBe('past');
  }
  // In a week only its own days
  expect(dayUnder(1, p, TODAY, 5, -60)).toBe(28);
});

it('with reduced motion it is there at once', () => {
  const s = newZoom();
  zoomTo(s, 2, TODAY);
  expect(stepZoom(s, plan({ calm: true }), 0.016)).toBe(false);
  expect(s.z).toBe(2);
  drawZoom(s, plan());
  expect(s.on[0]).toBe(0);
  expect(s.on[10]).toBe(1);
});

it('no week is drawn over the words while they are still there, nor out of its room', () => {
  const s = newZoom();
  s.at = TODAY;
  for (let z = 1; z <= 2; z += 0.02) {
    s.z = z;
    drawZoom(s, plan());
    for (let k = 0; k < 28; k += 1) {
      if (z <= 1.3) expect(s.on[k]).toBe(0);
      if (s.y[k]! < MONTH_TOP - 16) expect(s.on[k]).toBe(0);
    }
  }
  expect(s.on[10]).toBeCloseTo(1, 1);
});
