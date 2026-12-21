import { isHovered, usePressFade } from '../hover';

it('never hovers on the phone, and adds no style', () => {
  expect(isHovered({ pressed: false })).toBe(false);
  expect(usePressFade()).toBeNull();
});
