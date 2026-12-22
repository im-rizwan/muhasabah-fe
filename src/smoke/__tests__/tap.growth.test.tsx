import '../__testutils__/mocks';
import { tapEverything } from '../__testutils__/tap';

/** Every section of Growth, and the screen a skill opens: every press (tap.tsx). */
tapEverything([
  ...['study', 'skills', 'health'].map((section) => ({ url: `/growth?section=${section}`, title: 'Growth' })),
  { url: '/growth/skill/sk-1', title: 'Arabic grammar' },
]);
