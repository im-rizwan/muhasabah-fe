import '../__testutils__/mocks';
import { tapEverything } from '../__testutils__/tap';

/** Every section of Worship: every press (tap.tsx). */
tapEverything(['salah', 'quran', 'dhikr', 'fasting', 'giving'].map((section) => ({ url: `/worship?section=${section}`, title: 'Worship' })));
