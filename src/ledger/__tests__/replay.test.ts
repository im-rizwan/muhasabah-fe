import fs from 'fs';
import path from 'path';
import { gunzipSync } from 'zlib';
import { replay, type Recorded } from '../__testutils__/replay';

/**
 * Everything the server's own tests asked for entries, lists, the routine,
 * goals, the profile and prayer times (track-your-life d94ec5c, 22 December
 * 2026), with what it answered, asked again of the server inside the app.
 *
 * Left out, because the app can't see or doesn't need them: rows a test wrote
 * straight into the database, times from the Aladhan website, the list of juz,
 * and refusals of a badly made Idempotency-Key.
 */
it('answers everything as the server did', async () => {
  const recorded = JSON.parse(gunzipSync(fs.readFileSync(path.join(__dirname, 'replay.json.gz'))).toString()) as Recorded[];
  const now = jest.spyOn(Date, 'now');
  const { asked, differences, shelves } = await replay(recorded, (ms) => now.mockReturnValue(ms));
  now.mockRestore();
  expect(differences).toEqual([]);
  expect(asked).toBeGreaterThan(2500);
  // And all of it was kept, not only held in memory
  expect(shelves.filter((s) => s.rows.size).length).toBeGreaterThan(400);
}, 180_000);
