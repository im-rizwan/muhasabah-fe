import * as SQLite from 'expo-sqlite';
import { openShelf, removeShelf } from '../shelf';

/** The phone's folder, and whether it has room for SQLite to fold the side files into the main one. */
const mockFiles = new Set<string>();
let mockRoom = true;
let mockKeyFits = true;
jest.mock('@/services/device-key', () => ({ deviceKey: () => 'a'.repeat(64) }));
jest.mock('expo-sqlite', () => ({
  deleteDatabaseAsync: jest.fn(async (file: string) => {
    if (!mockFiles.delete(file)) throw new Error(`Database '${file}' not found`);
  }),
  openDatabaseAsync: async (file: string) => {
    if (!mockFiles.has(file)) mockKeyFits = true;
    mockFiles.add(file);
    return {
      execAsync: async (sql: string) => void (/journal_mode = wal/.test(sql) && [`${file}-wal`, `${file}-shm`].forEach((f) => mockFiles.add(f))),
      getFirstAsync: async (sql: string) => {
        if (/sqlite_master/.test(sql) && !mockKeyFits) throw new Error('file is not a database');
        return { cipher_version: '4' };
      },
      closeAsync: async () => void (mockRoom && [`${file}-wal`, `${file}-shm`].forEach((f) => mockFiles.delete(f))),
    };
  },
}));
beforeEach(() => {
  mockFiles.clear();
  mockRoom = mockKeyFits = true;
  jest.mocked(SQLite.deleteDatabaseAsync).mockClear();
});

it.each([true, false])('takes every file of an account off the phone, and nobody else’s (room left: %s)', async (room) => {
  mockRoom = room;
  mockFiles.add('muhasabah-other.db').add('muhasabah-other.db-wal');
  await (await openShelf('me')).close();
  expect(mockFiles.has('muhasabah-me.db-wal')).toBe(!room);
  await removeShelf('me');
  expect([...mockFiles]).toEqual(['muhasabah-other.db', 'muhasabah-other.db-wal']);
  // And again, with nothing there
  await removeShelf('me');
});

it('takes the side files also when the file itself is gone already', async () => {
  mockFiles.add('muhasabah-me.db-wal').add('muhasabah-me.db-shm');
  await removeShelf('me');
  expect([...mockFiles]).toEqual([]);
});

it('says when the file can’t be removed, and leaves what belongs to it', async () => {
  mockFiles.add('muhasabah-me.db').add('muhasabah-me.db-wal');
  jest.mocked(SQLite.deleteDatabaseAsync).mockRejectedValueOnce(new Error('Unable to delete database that is currently open'));
  await expect(removeShelf('me')).rejects.toThrow('currently open');
  expect(mockFiles.size).toBe(2);
});

it('begins anew, without the old side files, where this phone’s key doesn’t open the file', async () => {
  mockFiles.add('muhasabah-me.db').add('muhasabah-me.db-journal');
  mockKeyFits = false;
  await openShelf('me');
  expect([...mockFiles].sort()).toEqual(['muhasabah-me.db', 'muhasabah-me.db-shm', 'muhasabah-me.db-wal']);
});
