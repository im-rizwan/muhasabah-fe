import { Animated } from 'react-native';
import { tabMotion } from '../tab-motion';

it('moves a page in from the side its tab is on, and is still under reduced motion', () => {
  expect(tabMotion(true)).toEqual({ animation: 'none' });
  const { animation, transitionSpec, sceneStyleInterpolator } = tabMotion(false);
  expect(animation).toBe('shift');
  // Quick enough to be over before the next press
  expect(transitionSpec).toMatchObject({ animation: 'timing', config: { duration: 220 } });
  const at = (progress: number) => {
    const { sceneStyle } = sceneStyleInterpolator!({ current: { progress: new Animated.Value(progress) } } as never);
    const s = sceneStyle as unknown as { opacity: { __getValue(): number }; transform: { translateX: { __getValue(): number } }[] };
    return [s.opacity.__getValue(), s.transform[0]!.translateX.__getValue()];
  };
  expect([at(-1), at(0), at(1)]).toEqual([[0, -20], [1, 0], [0, 20]]);
});
