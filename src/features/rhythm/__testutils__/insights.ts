import type { RangeInsights } from '@/api/rhythm';

/** An answer with nothing logged. */
export function emptyInsights(startDate: string, endDate: string): RangeInsights {
  return {
    startDate,
    endDate,
    days: [],
    prayers: {
      logged: 0,
      days: 0,
      byPrayer: (['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const).map((name) => ({ name, days: 0 })),
      byStatus: [],
      byLocation: [],
      byRating: [],
      other: [],
    },
    quran: { verses: 0, days: 0, byActivity: [], bySurah: [] },
    dhikr: { count: 0, days: 0, byType: [] },
    fasting: { count: 0, byType: [] },
    charity: { count: 0, byType: [] },
    study: { minutes: 0, sessions: 0, days: 0, bySubject: [] },
    skills: [],
    health: { days: 0, sleep: { nights: 0, typicalMinutes: null, byQuality: [] }, movement: { minutes: 0, days: 0, byActivity: [] }, foods: [], fitrah: [] },
    tasks: { done: 0 },
    intentions: [],
  };
}

/** December 2026 so far (1 to 14 December), as RH-Month and the reports draw it. */
export function decemberInsights(): RangeInsights {
  const base = emptyInsights('2026-12-01', '2026-12-14');
  return {
    ...base,
    days: [
      { date: '2026-12-06', areas: ['prayer', 'dhikr', 'charity', 'health'], prayers: 4, quranVerses: 0, tasksDone: 0 },
      { date: '2026-12-07', areas: ['fasting'], prayers: 0, quranVerses: 0, tasksDone: 0 },
      { date: '2026-12-09', areas: ['prayer', 'quran', 'dhikr', 'health'], prayers: 5, quranVerses: 120, tasksDone: 0 },
      {
        date: '2026-12-10',
        areas: ['prayer', 'dhikr', 'fasting', 'study', 'health', 'tasks'],
        prayers: 5,
        quranVerses: 0,
        tasksDone: 1,
      },
      { date: '2026-12-11', areas: ['prayer', 'quran', 'dhikr', 'skills', 'health', 'tasks'], prayers: 5, quranVerses: 177, tasksDone: 1 },
      { date: '2026-12-12', areas: ['prayer', 'quran', 'charity', 'study', 'health', 'tasks', 'dhikr', 'fasting'], prayers: 5, quranVerses: 0, tasksDone: 1 },
      { date: '2026-12-14', areas: ['prayer', 'quran'], prayers: 2, quranVerses: 203, tasksDone: 0 },
    ],
    prayers: {
      logged: 61,
      days: 6,
      byPrayer: [
        { name: 'FAJR', days: 11 },
        { name: 'ZUHR', days: 13 },
        { name: 'ASR', days: 12 },
        { name: 'MAGHRIB', days: 13 },
        { name: 'ISHA', days: 12 },
      ],
      byStatus: [
        { name: 'PRAYED_ON_TIME', label: 'Prayed on Time', count: 52 },
        { name: 'PRAYED_LATE', label: 'Prayed Late', count: 7 },
        { name: 'QADA', label: 'Qada', count: 2 },
      ],
      byLocation: [
        { id: 'home', name: 'Home', isDefault: true, count: 40 },
        { id: 'masjid', name: 'Masjid', isDefault: true, count: 18 },
        { id: 'work', name: 'Work', isDefault: true, count: 3 },
      ],
      byRating: [
        { rating: 5, count: 9 },
        { rating: 4, count: 21 },
        { rating: 3, count: 19 },
        { rating: 2, count: 7 },
        { rating: 1, count: 5 },
      ],
      other: [
        { id: 'witr', name: 'Witr', isDefault: true, count: 9, days: 9 },
        { id: 'duha', name: 'Duha', isDefault: true, count: 3, days: 3 },
        { id: 'tahajjud', name: 'Tahajjud', isDefault: true, count: 2, days: 2 },
      ],
    },
    quran: {
      verses: 540,
      days: 9,
      byActivity: [
        { name: 'RECITATION', label: 'Recitation', verses: 357 },
        { name: 'LISTENING', label: 'Listening', verses: 83 },
        { name: 'MEMORIZATION', label: 'Memorization', verses: 60 },
        { name: 'REVISION', label: 'Revision', verses: 40 },
      ],
      bySurah: [
        { surahNumber: 18, surahName: 'Al-Kahf', verses: 230 },
        { surahNumber: 2, surahName: 'Al-Baqarah', verses: 167 },
        { surahNumber: 36, surahName: 'Yasin', verses: 83 },
        { surahNumber: 67, surahName: 'Al-Mulk', verses: 60 },
      ],
    },
    dhikr: {
      count: 2450,
      days: 4,
      byType: [
        { id: 'ist', name: 'Istighfar', count: 1200 },
        { id: 'sub', name: 'Subhanallah', count: 500 },
        { id: 'alh', name: 'Alhamdulillah', count: 400 },
        { id: 'akb', name: 'Allahu akbar', count: 350 },
      ],
    },
    fasting: {
      count: 5,
      byType: [
        { id: 'qada', name: 'Making up a Ramadan fast', count: 3 },
        { id: 'mt', name: 'Monday or Thursday', count: 2 },
      ],
    },
    charity: {
      count: 4,
      byType: [
        { id: 'sad', name: 'Sadaqah', count: 2 },
        { id: 'help', name: 'Helping someone', count: 1 },
        { id: 'time', name: 'Time given', count: 1 },
      ],
    },
    study: {
      minutes: 660,
      sessions: 3,
      days: 3,
      bySubject: [
        { id: 'fiqh', name: 'Fiqh of prayer', minutes: 210 },
        { id: 'tafsir', name: 'Tafsir', minutes: 165 },
        { id: 'arabic', name: 'Arabic', minutes: 150 },
        { id: 'seerah', name: 'Seerah', minutes: 135 },
      ],
    },
    skills: [
      { id: 'ar', name: 'Arabic language', archived: false, progressBefore: 25, firstProgress: 40, lastProgress: 50, entries: 2, topicsCovered: 3, topicsTotal: 8 },
      // Archived since: listed for its entry, with no screen to open
      { id: 'sw', name: 'Swimming', archived: true, progressBefore: null, firstProgress: 0, lastProgress: 0, entries: 1, topicsCovered: 1, topicsTotal: 4 },
      { id: 'ps', name: 'Public speaking', archived: false, progressBefore: 50, firstProgress: null, lastProgress: null, entries: 0, topicsCovered: 0, topicsTotal: 0 },
    ],
    health: {
      days: 6,
      sleep: {
        nights: 14,
        typicalMinutes: 370,
        byQuality: [
          { quality: 4, nights: 6 },
          { quality: 3, nights: 6 },
          { quality: 2, nights: 2 },
        ],
      },
      movement: {
        minutes: 720,
        days: 9,
        byActivity: [
          { id: 'walk', name: 'Walking', minutes: 420 },
          { id: 'foot', name: 'Football', minutes: 240 },
          { id: 'swim', name: 'Swimming', minutes: 60 },
        ],
      },
      foods: [
        { id: 'dates', name: 'Dates', isDefault: true, days: 9 },
        { id: 'honey', name: 'Honey', isDefault: true, days: 5 },
      ],
      fitrah: [
        { id: 'miswak', name: 'Miswak', isDefault: true, days: 12 },
        { id: 'nails', name: 'Clipping nails', isDefault: true, days: 2 },
      ],
    },
    tasks: { done: 9 },
    intentions: [
      { id: 'h1', intentionId: 'gentle', name: 'Be gentle at home', startDate: '2026-12-14', endDate: '2026-12-20', date: '2026-12-14', tasksDone: 2 },
      { id: 'h2', intentionId: 'tongue', name: 'Guard my tongue', startDate: '2026-12-01', endDate: '2026-12-07', date: '2026-12-01', tasksDone: 0 },
      { id: 'h3', intentionId: 'gentle', name: 'Be gentle at home', startDate: '2026-12-01', endDate: '2026-12-03', date: '2026-12-01', tasksDone: 2 },
    ],
  };
}
