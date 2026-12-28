import * as SQLite from 'expo-sqlite';
import { deviceKey } from '@/services/device-key';
import type { Change, Shelf } from './ledger';

/**
 * One account's records on this phone: a database file of its own, locked with
 * the phone's key (SQLCipher). The web has its own version (shelf.web.ts).
 */
const fileOf = (userId: string) => `muhasabah-${userId}.db`;

export async function openShelf(userId: string): Promise<Shelf & { close(): Promise<void> }> {
  const file = fileOf(userId);
  let db = await opened(file);
  if (!db) {
    // Restored to another phone, or its key is gone: nothing can read it any more. What it held is on the server
    await remove(file);
    db = await opened(file);
    if (!db) throw new Error('The storage on this phone could not be opened');
  }
  const open = db;
  return {
    all: () => open.getAllAsync<{ name: string; json: string }>('select name, json from kept'),
    save: async (changes: Change[]) => {
      if (!changes.length) return;
      // Exclusive to this connection: the ledger already does one thing at a time
      await open.withTransactionAsync(async () => {
        const put = await open.prepareAsync('insert into kept (name, json) values (?, ?) on conflict (name) do update set json = excluded.json');
        try {
          for (const { name, json } of changes) {
            if (json === null) await open.runAsync('delete from kept where name = ?', name);
            else await put.executeAsync(name, json);
          }
        } finally {
          await put.finalizeAsync();
        }
      });
    },
    close: () => open.closeAsync(),
  };
}

/** Null when the file is there and this phone's key doesn't open it. */
async function opened(file: string): Promise<SQLite.SQLiteDatabase | null> {
  const db = await SQLite.openDatabaseAsync(file);
  // The key first: nothing else can be read before it. It holds only 0-9 and a-f
  await db.execAsync(`pragma key = "x'${deviceKey()}'"`);
  try {
    await db.getFirstAsync('select count(*) from sqlite_master');
  } catch (error) {
    await db.closeAsync();
    if (/not a database|file is encrypted/i.test(String(error))) return null;
    throw error;
  }
  const cipher = await db.getFirstAsync<{ cipher_version: string }>('pragma cipher_version');
  // A build without SQLCipher would write everything readable, and say nothing
  if (!cipher?.cipher_version) {
    await db.closeAsync();
    throw new Error('This build cannot lock its storage');
  }
  await db.execAsync('pragma journal_mode = wal; pragma synchronous = full; create table if not exists kept (name text primary key not null, json text not null) without rowid;');
  return db;
}

/** Takes one account off this phone. */
export const removeShelf = (userId: string): Promise<void> => remove(fileOf(userId));

/**
 * The file, and those that SQLite keeps beside it while it's open. Closing it
 * takes them along, but not on a phone with no room left, and
 * `deleteDatabaseAsync` only takes the one file it is given.
 */
async function remove(file: string): Promise<void> {
  for (const part of ['', '-wal', '-shm', '-journal']) {
    await SQLite.deleteDatabaseAsync(file + part).catch((error: unknown) => {
      if (!/not found|does not exist/i.test(String(error))) throw error;
    });
  }
}
