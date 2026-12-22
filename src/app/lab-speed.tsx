import * as SQLite from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { rangeInsights } from '@/ledger/insights';
import { bookOf, type Twin } from '@/ledger/lab-twin';
import year from '../../lab/speed/year.json';

const twin = year as unknown as Twin;
const now = () => performance.now();
const spread = (ns: number[]) => { const s = [...ns].sort((a, b) => a - b); return `${s[s.length >> 1]!.toFixed(1)} (${s[0]!.toFixed(1)} to ${s[s.length - 1]!.toFixed(1)})`; };

async function measure(say: (line: string) => void) {
  const days = Object.entries(twin.book.days);
  const last = twin.today;
  const start = new Date(Date.parse(last) - 365 * 86_400_000).toISOString().slice(0, 10);
  const month = new Date(Date.parse(last) - 29 * 86_400_000).toISOString().slice(0, 10);
  const rows = days.map(([d, r]) => [d, JSON.stringify(r)] as const);
  say(`${rows.length} days, ${Math.round(rows.reduce((n, r) => n + r[1].length, 0) / 1024)} KB, ${twin.book.habits.length} habits`);
  const loop: number[] = [];
  for (let i = 0; i < 5; i++) { const a = now(); let x = 0; for (let k = 0; k < 3_000_000; k++) x = (x * 31 + k) | 0; loop.push(now() - a + (x === 1 ? 1 : 0)); }
  say(`loop of 3 million: ${spread(loop)} ms`);
  await SQLite.deleteDatabaseAsync('speed.db').catch(() => undefined);
  const T: Record<string, number[]> = { 'open the database': [], 'write a year': [], 'read a year': [], 'unpack a year': [], 'count a year': [], 'count a month': [], 'read, unpack, count a month': [], 'write one day': [] };
  let db = await SQLite.openDatabaseAsync('speed.db');
  await db.execAsync('pragma journal_mode = wal; create table if not exists records (id text primary key, box text not null) without rowid;');
  let a = now();
  await db.withTransactionAsync(async () => { for (const [d, j] of rows) await db.runAsync('insert or replace into records values (?, ?)', d, j); });
  T['write a year']!.push(now() - a);
  await db.closeAsync();
  for (let i = 0; i < 7; i++) {
    a = now(); db = await SQLite.openDatabaseAsync('speed.db'); T['open the database']!.push(now() - a);
    a = now(); const got = await db.getAllAsync<{ id: string; box: string }>('select id, box from records where id >= ? and id <= ?', start, last); T['read a year']!.push(now() - a);
    a = now(); const book = bookOf({ book: { ...twin.book, days: Object.fromEntries(got.map((g) => [g.id, JSON.parse(g.box)])) } }); T['unpack a year']!.push(now() - a);
    a = now(); rangeInsights(book, start, last, last); T['count a year']!.push(now() - a);
    a = now(); rangeInsights(book, month, last, last); T['count a month']!.push(now() - a);
    a = now();
    const m = await db.getAllAsync<{ id: string; box: string }>('select id, box from records where id >= ? and id <= ?', month, last);
    rangeInsights(bookOf({ book: { ...twin.book, days: Object.fromEntries(m.map((g) => [g.id, JSON.parse(g.box)])) } }), month, last, last);
    T['read, unpack, count a month']!.push(now() - a);
    a = now(); await db.runAsync('insert or replace into records values (?, ?)', rows[0]![0], rows[0]![1]); T['write one day']!.push(now() - a);
    await db.closeAsync();
    await new Promise((r) => setTimeout(r, 200));
  }
  for (const [k, v] of Object.entries(T)) say(`${k}: ${spread(v)} ms`);
  say('done');
}

export default function Speed() {
  const [lines, setLines] = useState<string[]>([]);
  useEffect(() => {
    const t = setTimeout(() => void measure((l) => { console.log(`SPEED ${l}`); setLines((x) => [...x, l]); }).catch((e) => setLines((x) => [...x, String(e)])), 1500);
    return () => clearTimeout(t);
  }, []);
  return <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 80, gap: 8, backgroundColor: '#fff' }}>{lines.map((l) => <Text key={l} style={{ fontSize: 16, color: '#000' }}>{l}</Text>)}</ScrollView>;
}
