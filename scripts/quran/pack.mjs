#!/usr/bin/env node
/**
 * Packs the Quran for the app: src/quran/data/*.generated.ts from the two files their publishers give out.
 *
 *   node scripts/quran/pack.mjs <hafsData_v18.json> <english_saheeh_v1.1.2.csv>
 *
 * - The Arabic: King Fahd Glorious Quran Printing Complex, Hafs, version 18 (their "developer" set: text, page and
 *   surah of every verse), drawn only with the font they made for it (assets/fonts/KFGQPC-Hafs-18.ttf).
 * - The English: Noor International Center, V1.1.2, from QuranEnc.com. Their terms: word for word, naming the
 *   publisher, the source and the version, and keeping their note about the file with it.
 *
 * No verse is ever typed, corrected or tidied, here or anywhere: this copies whole verses, and stops at the first
 * thing that isn't as expected. To take a newer version, download it, look through what changed, and only then
 * change its fingerprint below.
 */
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../src/quran/data');
const ARABIC = '5d8bb91726e482839d0057633cb1973031e4d706fa9604eea5e08892f20ba140';
const ENGLISH = '6029cb17db0365e93856f2fec15561db64f3609dba90e28c72358ce71cacbc5e';

const sha = (x) => createHash('sha256').update(x).digest('hex');
const must = (ok, what) => {
  if (!ok) {
    console.error(`Stopped: ${what}`);
    process.exit(1);
  }
};
function read(file, fingerprint) {
  const bytes = readFileSync(file);
  must(sha(bytes) === fingerprint, `${file} isn't the file this was checked with (${sha(bytes)})`);
  return bytes.toString('utf8').replace(/^\ufeff/, '');
}

/** Rows of a CSV file as its own rules have it: quoted fields may hold commas, line breaks and doubled quotes. */
function csv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') field += text[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      rows.push([...row, field.replace(/\r$/, '')]);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows;
}

const [arabicFile, englishFile] = process.argv.slice(2);
must(arabicFile && englishFile, 'give the two files, the Arabic first');

const verses = JSON.parse(read(arabicFile, ARABIC));
must(verses.length === 6236, `${verses.length} verses, not 6,236`);
const DIGITS = '٠١٢٣٤٥٦٧٨٩';
const eastern = (n) => [...String(n)].map((d) => DIGITS[Number(d)]).join('');
const surahs = [];
const pages = [];
verses.forEach((v, i) => {
  must(v.id === i + 1, `verse ${i + 1} is out of order`);
  if (v.aya_no === 1) surahs.push([]);
  must(v.sora === surahs.length && v.aya_no === surahs.at(-1).length + 1, `${v.sora}:${v.aya_no} is out of order`);
  // Each verse ends with its own number, which their font draws as the verse marker
  must(v.aya_text.endsWith(`\u00a0${eastern(v.aya_no)}`) && !/[\n\r]/.test(v.aya_text), `${v.sora}:${v.aya_no} doesn't end with its number`);
  must(/^[\u0621-\u064a ]+$/.test(v.aya_text_emlaey), `${v.sora}:${v.aya_no} has something but letters in its plain text`);
  surahs.at(-1).push(v);
  if (v.page !== pages.length) {
    must(v.page === pages.length + 1, `page ${pages.length + 1} is missing`);
    pages.push(i);
  }
});
must(surahs.length === 114 && pages.length === 604, `${surahs.length} surahs and ${pages.length} pages`);

/*
 * Where each juz begins. Their list puts the start of the 4th at 3:92 and of the 11th at 9:94, but in their own text the
 * mark that opens a quarter (۞) stands at 3:93 and 9:93, where printed copies and Tanzil begin them too. The text wins.
 */
const MOVED = { 4: [3, 92, 3, 93], 11: [9, 94, 9, 93] };
const at = (s, a) => verses.findIndex((v) => v.sora === s && v.aya_no === a);
const juz = [];
for (let n = 1; n <= 30; n++) {
  let start = verses.findIndex((v) => v.jozz === n);
  if (MOVED[n]) {
    const [s, a, s2, a2] = MOVED[n];
    must(start === at(s, a), `juz ${n} no longer begins where it did in their list`);
    start = at(s2, a2);
    must(verses[start].aya_text.startsWith('۞'), `no mark at ${s2}:${a2}`);
  } else must(verses[start].aya_text.startsWith('۞') || verses[start].aya_no === 1, `juz ${n} begins without its mark`);
  must(!juz.length || start > juz.at(-1), `juz ${n} is out of order`);
  juz.push(start);
}

const rows = csv(read(englishFile, ENGLISH));
const about = rows[0][0];
must(about.startsWith('Translation Info:') && about.includes('english_saheeh') && about.includes('(v1.1.2-csv.1)'), 'the note at the top of the translation has changed');
must(rows[1].join() === 'id,sura,aya,translation,footnotes', 'the columns of the translation have changed');
const english = rows.slice(2);
must(english.length === verses.length, `${english.length} verses in the translation`);
const marksIn = (text) => [...text.matchAll(/\[(\d+)\]/g)].map((m) => m[1]);
const seen = new Set();
english.forEach((r, i) => {
  const v = verses[i];
  const where = `${v.sora}:${v.aya_no}`;
  must(r.length === 5 && Number(r[1]) === v.sora && Number(r[2]) === v.aya_no, `the translation has another verse at ${where}`);
  must(r[3].trim() && !/[\n\r]/.test(r[3]), `the translation of ${where} is empty or in two lines`);
  // Every footnote a verse points to is there, and no other: [12] in the verse, "[12] ..." at the start of a line below
  const notes = [...r[4].matchAll(/^\[(\d+)\] /gm)].map((m) => m[1]);
  must(marksIn(r[3]).join() === notes.join() && (!r[4] || r[4].startsWith('[')), `the footnotes of ${where} don't match their marks`);
  for (const n of notes) must(!seen.has(n) && seen.add(n), `footnote ${n} is there twice`);
});

const bySurah = (list) => {
  let i = 0;
  return surahs.map((s) => list.slice(i, (i += s.length)));
};
const lines = (list) => bySurah(list).map((s) => `  ${JSON.stringify(s.join('\n'))},\n`).join('');
const HEAD = '// GENERATED by scripts/quran/pack.mjs from its publisher\'s own file. Never edit by hand: not a letter, mark or space.\n';
const texts = `/** One entry a surah, its verses one to a line. */\n`;
const write = (name, body) => {
  writeFileSync(path.join(OUT, `${name}.generated.ts`), HEAD + body);
  console.log(`${name}: ${Math.round(Buffer.byteLength(body) / 1024)} KB`);
};
const arabic = verses.map((v) => v.aya_text);
const translation = english.map((r) => r[3]);
const footnotes = english.map((r) => r[4]).filter(Boolean);

write('arabic', `// King Fahd Glorious Quran Printing Complex, Hafs, version 18. Only ever drawn with their own font.\n${texts}export const ARABIC: readonly string[] = [\n${lines(arabic)}];\n`);
write('plain', `// The same verses in everyday spelling without marks, from the same file: to search in, never to show.\n${texts}export const PLAIN: readonly string[] = [\n${lines(verses.map((v) => v.aya_text_emlaey))}];\n`);
write(
  'english',
  `/*\n${about.replace(/\r/g, '')}\n*/\n${texts}export const ENGLISH: readonly string[] = [\n${lines(translation)}];\n\n/** The translator's footnotes, each opening with its number in brackets, at the start of a line. */\nexport const ENGLISH_NOTES = ${JSON.stringify(footnotes.join('\n'))};\n`
);
write(
  'places',
  `/** How many verses each surah has. */\nexport const VERSES: readonly number[] = ${JSON.stringify(surahs.map((s) => s.length))};\n\n/** The verse each page of the King Fahd copy begins with, counted from 0 through the whole Quran. */\nexport const PAGES: readonly number[] = ${JSON.stringify(pages)};\n\n/** The verse each juz begins with, counted the same way. */\nexport const JUZ: readonly number[] = ${JSON.stringify(juz)};\n`
);
write(
  'fingerprints',
  `/** What the checks compare the texts above with (src/quran/__tests__/data.test.ts): every verse, one to a line. */\nexport const FINGERPRINTS = {\n${Object.entries({
    arabic: sha(arabic.join('\n')),
    plain: sha(verses.map((v) => v.aya_text_emlaey).join('\n')),
    english: sha(translation.join('\n')),
    englishNotes: sha(footnotes.join('\n')),
    font: sha(readFileSync(path.join(OUT, '../../../assets/fonts/KFGQPC-Hafs-18.ttf'))),
  })
    .map(([k, v]) => `  ${k}: '${v}',\n`)
    .join('')}} as const;\n`
);
