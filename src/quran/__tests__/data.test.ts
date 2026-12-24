import { createHash } from 'crypto';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { SURAHS } from '@/ledger/catalogue';
import { ARABIC } from '../data/arabic.generated';
import { ENGLISH, ENGLISH_NOTES } from '../data/english.generated';
import { FINGERPRINTS } from '../data/fingerprints.generated';
import { PLAIN } from '../data/plain.generated';
import { indexOf, juzOf, juzStart, pageOf, pageStart, parseRef, refText, SURAH_COUNT, verseAt, VERSE_COUNT, versesIn } from '../places';
import { footnotes, loadEnglish, loadQuran, pieces } from '../text';

const ROOT = path.resolve(__dirname, '../../..');
const sha = (x: string | Buffer) => createHash('sha256').update(x).digest('hex');

describe('the texts are the ones their publishers gave out', () => {
  // Any letter, mark or space changed anywhere changes these
  it.each([
    ['the Arabic', ARABIC.join('\n'), FINGERPRINTS.arabic],
    ['the Arabic without marks', PLAIN.join('\n'), FINGERPRINTS.plain],
    ['the English', ENGLISH.join('\n'), FINGERPRINTS.english],
    ['its footnotes', ENGLISH_NOTES, FINGERPRINTS.englishNotes],
  ])('%s', (_, text, fingerprint) => expect(sha(text)).toBe(fingerprint));

  // Written here too, so packing another file can't pass by changing the generated ones alone
  it('are still the ones checked on 24 December 2026', () => {
    expect(FINGERPRINTS).toEqual({
      arabic: '516cd0a7753c2e2959fc45d5af3012f9c94b18dd1fbf43f1a80b5b3bab907c12',
      plain: '7b8f21484a82efc8350f0ff8b4352dd1aa232b603f6ff4970337ef8750a56c23',
      english: '7471e19bb74c4239e8c83c57997d8ab8e75998b985c9e259f7a4fa284df7f8db',
      englishNotes: '05f48daefaa7caefb37dc0b75b79fd6928a3563d424c065534794b804e1e370b',
      font: 'a0636e68e375af9552470d67773936f54d536e6586ce2608311b2fe7f9cbec3a',
    });
  });

  it('every surah has its verses, in all three', () => {
    for (const texts of [ARABIC, PLAIN, ENGLISH]) expect(texts.map((s) => s.split('\n').length)).toEqual(SURAHS.map((s) => s.verseCount));
    expect(VERSE_COUNT).toBe(6236);
  });

  it('the letters of both Arabic texts say the same words', () => {
    // The Quran's own spelling differs from everyday Arabic: small alifs, one lam in al-layl, an open ta in ni'mat and
    // rahmat, a sad read as a sin, a small nun. Everything else is the same letter for letter, in every verse
    const bones = (t: string) => t.replace(/ص/g, 'س').replace(/[^\u0628\u062b-\u063a\u0641-\u0645]/g, '').replace(/ل+/g, 'ل');
    ARABIC.forEach((s, i) => expect(s.split('\n').map(bones)).toEqual(PLAIN[i]!.split('\n').map(bones)));
  });
});

describe('the font', () => {
  const font = readFileSync(path.join(ROOT, 'assets/fonts/KFGQPC-Hafs-18.ttf'));
  it('is the one made for this text, unchanged', () => expect(sha(font)).toBe(FINGERPRINTS.font));

  it('has every character of it', () => {
    const drawn = charactersOf(font);
    const used = new Set(ARABIC.join('').replace(/\n/g, ''));
    expect([...used].filter((c) => !drawn.has(c.codePointAt(0)!)).map((c) => c.codePointAt(0)!.toString(16))).toEqual([]);
  });

  it('the Arabic text is loaded in one place, and its font is named in one', () => {
    const files = sources(path.join(ROOT, 'src'));
    const using = (what: string) => files.filter((f) => !f.includes('__tests__') && !f.endsWith('.generated.ts') && readFileSync(f, 'utf8').includes(what)).map((f) => path.relative(ROOT, f));
    expect(using('data/arabic.generated')).toEqual(['src/quran/text.ts']);
    expect(using('KFGQPC-Hafs-18')).toEqual(['src/quran/font.ts']);
    // The words reach a screen through one file, which has their font
    expect(using('.arabic(')).toEqual(['src/quran/Ayah.tsx']);
  });
});

describe('places', () => {
  it('every verse is found again from its index', () => {
    for (let i = 0; i < VERSE_COUNT; i++) expect(indexOf(verseAt(i))).toBe(i);
    expect([verseAt(0), verseAt(7), verseAt(VERSE_COUNT - 1)].map(refText)).toEqual(['1:1', '2:1', '114:6']);
  });

  it('pages and juz of the King Fahd copy', () => {
    expect([pageOf({ surah: 1, verse: 1 }), pageOf({ surah: 2, verse: 255 }), pageOf({ surah: 67, verse: 12 }), pageOf({ surah: 67, verse: 13 }), pageOf({ surah: 114, verse: 6 })]).toEqual([1, 42, 562, 563, 604]);
    expect([pageStart(562), pageStart(604)].map(refText)).toEqual(['67:1', '112:1']);
    expect(refText(juzStart(30))).toBe('78:1');
    // The two their list had a verse off; the mark in the text says where they begin
    expect([4, 11].map((j) => refText(juzStart(j)))).toEqual(['3:93', '9:93']);
    expect([juzOf({ surah: 3, verse: 92 }), juzOf({ surah: 9, verse: 93 })]).toEqual([3, 11]);
  });

  it('each surah is in the juz the app has always shown', () => {
    const of = (surah: number) => ({ number: surah, juzStart: juzOf({ surah, verse: 1 }), juzEnd: juzOf({ surah, verse: versesIn(surah) }) });
    expect(Array.from({ length: SURAH_COUNT }, (_, i) => of(i + 1))).toEqual(SURAHS.map(({ number, juzStart: a, juzEnd: b }) => ({ number, juzStart: a, juzEnd: b })));
  });

  it('a verse typed by its numbers', () => {
    expect([' 2:255 ', '2 255', '2.255', '67:31', '115:1', '0:1', 'mulk', '2'].map((t) => parseRef(t) && refText(parseRef(t)!))).toEqual(['2:255', '2:255', '2:255', null, null, null, null, null]);
  });
});

describe('the translation', () => {
  it('every footnote a verse points to is there, and no other', async () => {
    const pointed = ENGLISH.join('\n').match(/\[\d+\]/g)!.map((m) => Number(m.slice(1, -1)));
    expect([...footnotes(ENGLISH_NOTES).keys()]).toEqual(pointed);
    const english = await loadEnglish();
    expect(english.note(pointed[0]!)).toMatch(/^Allāh is a proper name/);
    expect(english.note(1)).toBeNull();
  });

  it('a verse in pieces keeps every word', () => {
    for (const verse of ENGLISH.flatMap((s) => s.split('\n'))) expect(pieces(verse).map((p) => ('text' in p ? p.text : `[${p.note}]`)).join('')).toBe(verse);
    // "[All]" is the translator's own bracket, not a footnote
    expect(pieces(ENGLISH[0]!.split('\n')[1]!)).toEqual([{ text: '[All] praise is [due] to Allāh, Lord' }, { note: 4 }, { text: ' of the worlds -' }]);
  });

  it('loads as the reader asks for it', async () => {
    const [quran, english] = await Promise.all([loadQuran(), loadEnglish()]);
    expect([quran.arabic(67).length, quran.plain(67).length, english.verses(67).length]).toEqual([30, 30, 30]);
    expect(await loadQuran()).toBe(quran);
  });
});

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));
}

/** The characters a TrueType font maps to a drawing (its cmap table, formats 4 and 12). */
function charactersOf(font: Buffer): Set<number> {
  const found = new Set<number>();
  const tables = font.readUInt16BE(4);
  let cmap = 0;
  for (let i = 0; i < tables; i++) if (font.toString('latin1', 12 + i * 16, 16 + i * 16) === 'cmap') cmap = font.readUInt32BE(12 + i * 16 + 8);
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
    const at = cmap + font.readUInt32BE(cmap + 4 + i * 8 + 4);
    const kind = font.readUInt16BE(at);
    if (kind === 12) {
      for (let g = 0; g < font.readUInt32BE(at + 12); g++) for (let c = font.readUInt32BE(at + 16 + g * 12); c <= font.readUInt32BE(at + 20 + g * 12); c++) found.add(c);
    } else if (kind === 4) {
      const n = font.readUInt16BE(at + 6);
      for (let s = 0; s < n; s += 2) {
        const [end, start, delta, range] = [at + 14 + s, at + 16 + n + s, at + 16 + n * 2 + s, at + 16 + n * 3 + s];
        for (let c = font.readUInt16BE(start); c <= font.readUInt16BE(end) && c !== 0xffff; c++) {
          const offset = font.readUInt16BE(range);
          const glyph = offset ? font.readUInt16BE(range + offset + 2 * (c - font.readUInt16BE(start))) : 0;
          if (offset ? glyph : (c + font.readUInt16BE(delta)) & 0xffff) found.add(c);
        }
      }
    }
  }
  return found;
}
