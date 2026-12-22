import '../__testutils__/mocks';
import { tapEverything } from '../__testutils__/tap';

/** Every section of Growth, and the screens its rows open: every press (tap.tsx). */
tapEverything([
  ...['study', 'skills', 'health', 'intentions'].map((section) => ({ url: `/growth?section=${section}`, title: 'Growth' })),
  { url: '/plan/intentions', title: 'Your intentions' },
  { url: '/plan/tasks', title: 'Tasks' },
  { url: '/growth/skill/sk-1', title: 'Arabic grammar' },
]);
