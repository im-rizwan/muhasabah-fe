# 5 · Quran


## Quran  —  /tracking/quran, /reference/surahs, /reference/juzz, /reference/quran-activity-types

Entry: Worship › Quran, or Today › Also today › Quran.
Home: two cumulative StatCards (they only ever grow: never a daily target or a 'behind'), 'Log reading', then recent logs grouped by day (GET list, newest first, paged).
Log sheet: activity Chips from quran-activity-types (RECITATION = Reading, MEMORIZATION = Memorising, REVISION = Revising, TAFSIR = Tafsir, TRANSLATION = Translation, LISTENING = Listening); Surah picker (search by name or number, shows English meaning, verse count, juz and Arabic name, all from /reference/surahs: meaning, verseCount, juzStart, juzEnd, arabicName); verses with − / + or typed; Juz optional and suggested from the surah; Day defaults to today.
Save = POST {surahNumber, quranActivityTypeId, versesCount, juzzNumber, date, notes}; the server fills surahName. Toast with Undo.
Client check: verses can't be more than the surah has ('Al-Mulk has 30 verses'); the API also returns 422 VERSES_EXCEED_SURAH.
Tap a logged row = same sheet with Done and 'Clear this log' (PUT / DELETE).
Empty: EmptyState with one action.

QURAN API · notes for the backend team
63 (Built 15 Dec, now in main: /reference/surahs returns number, name, arabicName, meaning, verseCount, juzStart and juzEnd.) /reference/surahs and /reference/juzz have no response schema. The picker needs number, Arabic name, transliterated name, meaning, verse count, and the juz each surah spans. Please document them.
64 (Built 15 Dec, now in main: surahName is filled from surahNumber; a name that disagrees is replaced.) The log takes surahName and surahNumber separately, so they can disagree. Take surahNumber only and join the name from the reference list.
65 (Built 15 Dec: a reading longer than its surah gets 422 VERSES_EXCEED_SURAH with details.verseCount.) versesCount isn't checked against the surah's length (Al-Mulk accepts 40). Please return 422 when it's larger.
66 (Later, not in the first release: no verse ranges yet; versesCount only.) Only a count, no verse range. People think 'I read 1 to 10'. Add optional fromVerse and toVerse (versesCount derived), so the app can show where they stopped and suggest where to continue.
67 (Answered 15 Dec: two logs, as the note says.) A reading that crosses two surahs (end of Al-Kahf into Maryam) needs two logs. Fine for now; worth knowing.
68 (Later, not in the first release: verses only.) No pages unit. Many people count by page (Madani mushaf, 604 pages). Consider pages as an alternative to verses.
69 (Later, not in the first release: no stats endpoint; the app reads the list with startDate and endDate (up to 100 a page).) Cumulative stats (verses this month, surahs touched) need either a stats endpoint or the full list; paging through everything on each open won't scale.


## More states and pages


## Screens on this page

- **QR-Home**: Worship › Quran (390×1000) · [picture](../screens/06-quran/QR-Home.png) · [source](../screens/06-quran/source/QR-Home.dc.html)
- **QR-Log**: Log reading (390×844) · [picture](../screens/06-quran/QR-Log.png) · [source](../screens/06-quran/source/QR-Log.dc.html)
- **QR-Surah**: Choose a surah · search (390×844) · [picture](../screens/06-quran/QR-Surah.png) · [source](../screens/06-quran/source/QR-Surah.dc.html)
- **QR-Log-error**: More verses than the surah has (390×844) · [picture](../screens/06-quran/QR-Log-error.png) · [source](../screens/06-quran/source/QR-Log-error.dc.html)
- **QR-Logged**: Logged · toast with Undo (390×844) · [picture](../screens/06-quran/QR-Logged.png) · [source](../screens/06-quran/source/QR-Logged.dc.html)
- **QR-Empty**: Nothing logged yet (390×844) · [picture](../screens/06-quran/QR-Empty.png) · [source](../screens/06-quran/source/QR-Empty.dc.html)
- **QR-Edit**: Edit a Quran log (390×844) · [picture](../screens/06-quran/QR-Edit.png) · [source](../screens/06-quran/source/QR-Edit.dc.html)
- **QR-Juz**: Choose a juz (390×844) · [picture](../screens/06-quran/QR-Juz.png) · [source](../screens/06-quran/source/QR-Juz.dc.html)
- **QR-History**: Worship › Quran · older days (390×1500) · [picture](../screens/06-quran/QR-History.png) · [source](../screens/06-quran/source/QR-History.dc.html)
- **QR-Loading**: Worship › Quran · loading (390×1000) · [picture](../screens/06-quran/QR-Loading.png) · [source](../screens/06-quran/source/QR-Loading.dc.html)
- **QR-Offline**: Quran · saved offline (390×844) · [picture](../screens/06-quran/QR-Offline.png) · [source](../screens/06-quran/source/QR-Offline.dc.html)
- **QR-Sync-error**: Worship · couldn’t sync (390×844) · [picture](../screens/06-quran/QR-Sync-error.png) · [source](../screens/06-quran/source/QR-Sync-error.dc.html)
