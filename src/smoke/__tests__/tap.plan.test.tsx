import '../__testutils__/mocks';
import { SMOKE_IDS } from '../__testutils__/server';
import { tapEverything } from '../__testutils__/tap';

/** Every section of Plan, and the screens its rows open: every press (tap.tsx). */
tapEverything([
  ...['routine', 'tasks', 'goals', 'intentions'].map((section) => ({ url: `/plan?section=${section}`, title: 'Plan' })),
  { url: '/plan/start', title: 'Start small' },
  { url: '/plan/intentions', title: 'Your intentions' },
  { url: '/plan/tasks', title: 'Tasks' },
  { url: `/plan/version/${SMOKE_IDS.version}`, title: 'Travel' },
  { url: '/plan/excused', title: 'Excused days' },
]);
