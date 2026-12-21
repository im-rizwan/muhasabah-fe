import { namesStagger } from '../DayArc';

it('never staggers the names on the phone', () => {
  expect(namesStagger(216)).toBe(false);
});
