import '@/smoke/__testutils__/web-mocks';
import { namesStagger } from '@/components/ui/DayArc';

/** web-build/PLAN.md D: in a 320px window the day arc's names would overlap, so every other one drops a row. */
it('staggers the names only where they would overlap', () => {
  expect(namesStagger(216)).toBe(true); // a 320px window's card
  expect(namesStagger(286)).toBe(false); // a 390px phone's card
  expect(namesStagger(600)).toBe(false);
  expect(namesStagger(286, 1.5)).toBe(true); // larger text needs more room
  expect(namesStagger(0)).toBe(false); // not measured yet
});
