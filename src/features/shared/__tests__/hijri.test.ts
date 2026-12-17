import { HIJRI_MONTHS, hijriFor, hijriLabel, hijriMonthName, tabularHijri } from '../hijri';

describe('Hijri date', () => {
  it('words the overline: day and month', () => {
    expect(hijriLabel('2026-12-14')).toMatch(/^\d{1,2} Rajab$/);
  });

  const reader = (calendar: string) => {
    const f = new Intl.DateTimeFormat(`en-u-ca-${calendar}-nu-latn`, { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
    if (f.resolvedOptions().calendar !== calendar) return null;
    return (d: Date) => {
      const parts = f.formatToParts(d);
      const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
      return { day: get('day'), month: get('month'), year: get('year') };
    };
  };

  it('the fallback is the tabular (civil) calendar, day for day', () => {
    const civil = reader('islamic-civil');
    if (!civil) return;
    for (let i = 0; i < 3000; i += 7) {
      const d = new Date(Date.UTC(2024, 0, 1 + i, 12));
      expect(tabularHijri(d)).toEqual(civil(d));
    }
  });

  it('uses the platform’s Umm al-Qura calendar where it has one', () => {
    const umalqura = reader('islamic-umalqura');
    if (!umalqura) return;
    expect(hijriFor('2026-12-14')).toEqual(umalqura(new Date(Date.UTC(2026, 11, 14, 12))));
  });
});

describe('Hijri month names (one spelling for Today and Worship)', () => {
  it('uses the standard spellings, with the design’s Dhul Hijjah and Jumada al-Akhirah', () => {
    expect(HIJRI_MONTHS).toEqual([
      'Muharram',
      'Safar',
      'Rabi’ al-Awwal',
      'Rabi’ al-Thani',
      'Jumada al-Ula',
      'Jumada al-Akhirah',
      'Rajab',
      'Sha’ban',
      'Ramadan',
      'Shawwal',
      'Dhul Qa’dah',
      'Dhul Hijjah',
    ]);
  });

  it('names a month by its number, 1 to 12, wrapping either way', () => {
    expect(hijriMonthName(1)).toBe('Muharram');
    expect(hijriMonthName(12)).toBe('Dhul Hijjah');
    expect(hijriMonthName(0)).toBe('Dhul Hijjah');
    expect(hijriMonthName(13)).toBe('Muharram');
  });
});
