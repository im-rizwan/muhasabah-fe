import { BUILT_IN, LIST_NAMES, SURAHS } from '../catalogue';

/**
 * Every entry ever made may hold one of these keys, on every device a person
 * has. So a key here is never changed or taken away: an item that gets a new
 * name keeps its key, and one that isn't offered any more is `retired`.
 */
it('keeps every key as it was first used', () => {
  expect(LIST_NAMES.flatMap((list) => BUILT_IN[list].filter((i) => !i.retired).map((i) => i.id))).toEqual([
    'place.home', 'place.masjid', 'place.work',
    'prayer.sunnah', 'prayer.witr', 'prayer.duha', 'prayer.tahajjud', 'prayer.istikhara',
    'dhikr.subhanallah', 'dhikr.alhamdulillah', 'dhikr.allahu-akbar', 'dhikr.istighfar', 'dhikr.salawat',
    'fast.monday-or-thursday', 'fast.white-days', 'fast.making-up-a-ramadan-fast', 'fast.ramadan', 'fast.arafah', 'fast.ashura', 'fast.shawwal-six',
    'giving.sadaqah', 'giving.zakat', 'giving.sadaqah-jariyah', 'giving.helping-someone', 'giving.time-given', 'giving.a-kind-word',
    'subject.tafsir', 'subject.hadith', 'subject.fiqh-of-prayer', 'subject.seerah', 'subject.aqeedah', 'subject.arabic',
    'mode.with-a-teacher', 'mode.class', 'mode.book', 'mode.online-lecture', 'mode.podcast',
    'activity.walking', 'activity.running', 'activity.gym', 'activity.swimming', 'activity.cycling', 'activity.football',
    'food.dates', 'food.honey', 'food.water', 'food.black-seed', 'food.olive-oil', 'food.milk',
    'fitrah.miswak', 'fitrah.clipping-nails', 'fitrah.trimming-the-moustache', 'fitrah.removing-underarm-hair', 'fitrah.removing-pubic-hair',
  ]);
});

it('still knows what the first release offered', () => {
  expect(LIST_NAMES.flatMap((list) => BUILT_IN[list].filter((i) => i.retired).map((i) => i.id))).toEqual(['place.home-jamaah', 'prayer.eid', 'subject.fiqh', 'subject.islamic-history', 'mode.online-course', 'activity.horse-riding', 'fitrah.ghusl']);
});

it('has the whole Quran', () => {
  expect(SURAHS).toHaveLength(114);
  expect(SURAHS.reduce((n, s) => n + s.verseCount, 0)).toBe(6236);
});
