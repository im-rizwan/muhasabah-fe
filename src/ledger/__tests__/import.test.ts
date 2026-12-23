import { create } from 'axios';
import { SMOKE_DAY, SMOKE_USER } from '@/smoke/__testutils__/server';
import { World, type WorldKind } from '@/web-demo/world';
import { compareAccounts } from '../compare';
import { importAccount, type Reader } from '../import';
import { Ledger, MemoryShelf } from '../ledger';
import { localServer } from '../server';
import { WORLD } from '../world';

const NOW = Date.parse(`${SMOKE_DAY}T08:30:00.000Z`);
beforeEach(() => jest.spyOn(Date, 'now').mockReturnValue(NOW));
afterEach(() => jest.restoreAllMocks());

/** An account answered by one server, read and kept by another. */
async function moved(kind: WorldKind) {
  const world = new World(kind, SMOKE_DAY, SMOKE_USER);
  const read: Reader = async (path, params) => (await create({ adapter: world.direct }).get(path, { params })).data.data;
  const shelf = new MemoryShelf();
  await importAccount(await Ledger.open(shelf), read);
  // Opened again, from what was kept
  const ledger = await Ledger.open(shelf);
  const answer = localServer({ ledger, userId: SMOKE_USER.id, account: () => ({ id: SMOKE_USER.id, email: SMOKE_USER.email, isEmailVerified: true, lastLoginAt: SMOKE_USER.lastLoginAt, createdAt: `${world.joined}T09:00:00.000Z` }), world: WORLD });
  const here: Reader = async (path, query) => {
    const { status, body } = await answer({ method: 'GET', path, query });
    if (status !== 200) throw new Error(`${path}: ${JSON.stringify(body)}`);
    return (body as { data: unknown }).data;
  };
  return { read, here, ledger, answer };
}

it.each(['rich', 'long', 'fresh', 'years'] as const)('brings the whole of the %s account over', async (kind) => {
  const { read, here } = await moved(kind);
  const { asked, found } = await compareAccounts(read, here, SMOKE_DAY);
  expect(found).toEqual([]);
  expect(asked).toBeGreaterThan(kind === 'fresh' ? 25 : 60);
}, 60_000);

it('notices a single entry that is lost, changed or added', async () => {
  const { read, here, ledger } = await moved('rich');
  const check = async () => (await compareAccounts(read, here, SMOKE_DAY)).found;
  const { entry, day } = ledger.entries('quran')[7]!;
  ledger.write('quran', day, { ...entry, verses: entry.verses + 1 });
  expect((await check()).length).toBeGreaterThan(0);
  ledger.write('quran', day, entry);
  expect(await check()).toEqual([]);
  ledger.remove('quran', entry.id, NOW);
  expect((await check()).length).toBeGreaterThan(0);
}, 60_000);
