import type { Sacred } from '@/features/welcome/sacred';

/**
 * The verses that the pause can offer. Whole verses only, copied letter for
 * letter from the file named in `source` (the rules at the top of
 * features/welcome/sacred.ts hold here too, and a test compares them with it).
 *
 * TO ASK SOMEONE OF KNOWLEDGE before anyone but testers sees this: whether a
 * verse belongs here at all, on a page that people pass on their way to
 * something else, and whether these are the right ones. None is about what
 * someone is about to open, and none is a warning, so that no one is told off
 * with the Quran.
 */
const NOOR = 'English Translation, Noor International Center, V1.1.2 of 24/06/2025';
const verse = (surah: number, aya: number, text: string): Sacred => ({
  text,
  reference: `Quran ${surah}:${aya} · English translation, Noor International Center, V1.1.2 · QuranEnc.com`,
  source: `https://quranenc.com/en/browse/english_saheeh/${surah}/${aya} (${NOOR})`,
});

export const PAUSE_VERSES: readonly Sacred[] = [
  verse(2, 152, 'So remember Me; I will remember you. And be grateful to Me and do not deny Me.'),
  verse(2, 186, 'And when My servants ask you, [O Muḥammad], concerning Me - indeed I am near. I respond to the invocation of the supplicant when he calls upon Me. So let them respond to Me [by obedience] and believe in Me that they may be [rightly] guided.'),
  verse(94, 6, 'Indeed, with hardship [will be] ease.'),
];
