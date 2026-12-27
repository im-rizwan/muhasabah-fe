/**
 * Every line of Quran and hadith the opening pages and the time ahead show,
 * in one place so it can be read against its source. Copied letter for letter
 * from the published page named in `source`; never reworded, shortened inside
 * a sentence or translated here. Two things of a page are given in another
 * place: a footnote's marker (the note names the words it belongs to), and the
 * line that says who heard a hadith (named in the reference). A change is a change to sacred text: open
 * the source, copy from it, and have a second person compare the two.
 *
 * Both publishers allow reuse with credit, unchanged and free of charge, and
 * QuranEnc asks for the translation's version, so the reference carries it and
 * these pages must never sit behind a payment.
 */
export interface Sacred {
  /** The published words. */
  text: string;
  /** The translation's own footnote, and the words of the text it belongs to. */
  note?: { on: string; text: string };
  /** Shown under it: where it is, and whose translation. */
  reference: string;
  /** The page it was copied from, and which version of it. */
  source: string;
}

const NOOR = 'English Translation, Noor International Center, V1.1.2 of 24/06/2025';

export const HASHR_18: Sacred = {
  text: 'O you who have believed, fear Allāh. And let every soul look to what it has put forth for tomorrow - and fear Allāh. Indeed, Allāh is Aware of what you do.',
  reference: 'Quran 59:18 · English translation, Noor International Center, V1.1.2 · QuranEnc.com',
  source: `https://quranenc.com/en/browse/english_saheeh/59/18 (${NOOR})`,
};

export const ZUMAR_53: Sacred = {
  text: 'Say, "O My servants who have transgressed against themselves [by sinning], do not despair of the mercy of Allāh. Indeed, Allāh forgives all sins. Indeed, it is He who is the Forgiving, the Merciful."',
  note: { on: 'Allāh forgives all sins', text: 'For those who repent and correct themselves.' },
  reference: 'Quran 39:53 · English translation, Noor International Center, V1.1.2 · QuranEnc.com',
  source: `https://quranenc.com/en/browse/english_saheeh/39/53 (${NOOR})`,
};

export const CHEERFUL_FACE: Sacred = {
  text: '"Do not belittle any good deed, even if it be meeting your brother with a cheerful face."',
  reference: 'Abu Dharr, from the Prophet ﷺ · Muslim 2626 · Authentic · HadeethEnc.com',
  source: 'https://hadeethenc.com/en/browse/hadith/5348 (graded Authentic, Sahīh Muslim 2626)',
};

export const BILAL: Sacred = {
  text: 'Abu Hurayrah (may Allah be pleased with him) reported that the Prophet (ﷺ) said to Bilāl at the time of the Fajr prayer: "O Bilāl, tell me of the most rewarding deed you have done in Islam, for verily I heard the scuffle of your sandals ahead of me in Paradise." He (Bilāl) said: I do not consider any deed I have done more rewarding except that I never made ablution at any time of night or day without praying with that ablution as much as was ordained for me to pray.',
  reference: 'Bukhari 1149 and Muslim · Authentic · HadeethEnc.com',
  source: 'https://hadeethenc.com/en/browse/hadith/65849 (Agreed upon, graded Authentic, Sahīh Al-Bukhāri 1149)',
};

export const TWO_BLESSINGS: Sacred = {
  text: '"There are two blessings in which many people incur loss: health and free time."',
  reference: 'Ibn ‘Abbās, from the Prophet ﷺ · Bukhari 6412 · Authentic · HadeethEnc.com',
  source: 'https://hadeethenc.com/en/browse/hadith/5449 (graded Authentic, Sahīh Al-Bukhāri 6412)',
};

// ── The time ahead, by stage of life ──────────────────────────────────────────

export const KAHF_13: Sacred = {
  text: 'It is We who relate to you, [O Muḥammad], their story in truth. Indeed, they were youths who believed in their Lord, and We increased them in guidance.',
  reference: 'Quran 18:13 · English translation, Noor International Center, V1.1.2 · QuranEnc.com',
  source: `https://quranenc.com/en/browse/english_saheeh/18/13 (${NOOR})`,
};

export const HUD_114: Sacred = {
  text: 'And establish prayer at the two ends of the day and at the approach of the night. Indeed, good deeds do away with misdeeds. That is a reminder for those who remember.',
  reference: 'Quran 11:114 · English translation, Noor International Center, V1.1.2 · QuranEnc.com',
  source: `https://quranenc.com/en/browse/english_saheeh/11/114 (${NOOR})`,
};

export const LONG_LIFE: Sacred = {
  text: '"The best of people is the one whose life is long and his deeds are good."',
  reference: 'Abdullāh ibn Busr al-Aslami, from the Prophet ﷺ · Tirmidhi and Ahmad · Authentic · HadeethEnc.com',
  source: 'https://hadeethenc.com/en/browse/hadith/3710 (graded Authentic, narrated by At-Termedhy, Ahmad, Ad-Daarimi)',
};

export const UNTIL_THE_LAST: Sacred = {
  text: '"Allah, Blessed and Exalted, accepts the slave\'s repentance as long as his death rattle has not yet reached his throat."',
  reference: '‘Abdullāh ibn ‘Umar, from the Prophet ﷺ · Tirmidhi, Ibn Majah and Ahmad · Good · HadeethEnc.com',
  source: 'https://hadeethenc.com/en/browse/hadith/4315 (graded Good hadith, narrated by Ibn Majah, At-Termedhy, Ahmad)',
};

/** Only the fact is used, not the translation's words: the Prophet ﷺ died at sixty-three. */
export const AGE_63_REFERENCE = 'Bukhari 3536';

/**
 * Only the meaning is given, in the app's own words: the ages of his community
 * are between sixty and seventy, and few pass that. From Abu Hurayrah, graded
 * Hasan: https://sunnah.com/tirmidhi:3550, the same in Ibn Majah 4236, and in
 * Arabic at https://hadeethenc.com/ar/browse/hadith/66230.
 */
export const AGES_REFERENCE = 'Tirmidhi 3550, graded Good';
