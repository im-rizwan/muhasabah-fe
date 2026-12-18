import { authApi } from '@/api/auth';
import { __setAdapterForTests, api, http, setSessionExpiredHandler } from '@/api/client';
import { toApiError, type ApiError } from '@/api/errors';
import type { Envelope } from '@/api/types';
import { usersApi } from '@/api/users';
import { tokenStore } from '@/services/tokens';
import type { OfflineMutationDefinition, OutboxRequest } from '@/sync';
import type { AxiosAdapter } from 'axios';
import { nodeHttpAdapter } from './node-adapter';
import { latestOtp } from './db';
import { LIST_NAMES, listsApi, type CustomItem, type ListName } from '@/api/lists';
import { today } from '@/features/growth/shared/dates';
import { nameProblem } from '@/features/lists/logic';
import { addItem, archiveItem, removeItem, renameItem, unarchiveItem, type AddItemVars } from '@/features/lists/mutations';

jest.mock('@/constants/config', () => ({
  Config: { apiUrl: process.env.E2E_API_URL ?? 'http://localhost:3001/api/v1', appEnv: 'test', sentryDsn: '' },
}));
jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => 'Muhasabah/1.0 (iPhone; iOS 18)' }));
jest.mock('@/services/secure-storage', () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string) => void store.set(k, v),
      remove: async (k: string) => void store.delete(k),
    },
  };
});
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

/** The shared node adapter drops `params` and turns an empty (204) body into null, where axios in the app gives ''. */
const adapter: AxiosAdapter = async (config) => {
  const query = new URLSearchParams(
    Object.entries((config.params ?? {}) as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => [k, String(v)])
  ).toString();
  const res = await nodeHttpAdapter({ ...config, params: undefined, url: query ? `${config.url}?${query}` : config.url });
  return res.data === null ? { ...res, data: '' } : res;
};

const fails = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('expected a failure');
    },
    (e: ApiError) => e
  );

/** Sends a write exactly as the outbox would: the definition's own request, through the same axios instance. */
async function send<V, T = unknown>(def: OfflineMutationDefinition<V, any>, vars: V): Promise<T> {
  return sendRequest<T>(def.request(vars, { clientId: 'e2e' }));
}

async function sendRequest<T>(req: OutboxRequest): Promise<T> {
  try {
    const res = await http.request<Envelope<T>>({ method: req.method, url: req.path, data: req.body });
    return res.data?.data as T;
  } catch (error) {
    throw toApiError(error);
  }
}

/** What the outbox does on a conflict: asks the definition, then sends its fix (or takes its answer). */
async function resolveConflict<V, T>(def: OfflineMutationDefinition<V, any>, vars: V, error: ApiError): Promise<T | 'resolved'> {
  const fix = await def.onConflict!(error, { request: def.request(vars, { clientId: 'e2e' }), vars });
  if (!fix) throw new Error('no fix for the conflict');
  if (fix === 'resolved') return fix;
  if ('resolved' in fix) return fix.data as T;
  return sendRequest<T>(fix as OutboxRequest);
}

const stamp = Date.now();
const email = `e2e.lists.${stamp}@example.com`;
const password = 'Quiet-dawn24';
const day = today();

beforeAll(async () => {
  __setAdapterForTests(adapter);
  setSessionExpiredHandler(null);
  await authApi.register(email, password);
  const res = await authApi.verifyEmail(email, latestOtp(email, 'EMAIL_VERIFICATION'));
  await tokenStore.set(res.tokens);
  await usersApi.onboard({ displayName: 'Lists tester', age: 30, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 });
});

const add = (list: ListName, name: string, extra: Partial<AddItemVars> = {}) => send<AddItemVars, CustomItem>(addItem, { list, name, ...extra });

describe('Your lists against the real API', () => {
  it('reads all ten lists, archived included, with built-ins and counts', async () => {
    for (const list of LIST_NAMES) {
      const items = await listsApi.read(list, true);
      expect(items.length).toBeGreaterThan(0);
      expect(items.every((i) => typeof i.usageCount === 'number')).toBe(true);
      expect(items.some((i) => i.isDefault)).toBe(true);
    }
  });

  it('adds, renames and removes one of theirs in every list; built-ins stay as they are', async () => {
    for (const list of LIST_NAMES) {
      const name = `Mine ${stamp} ${list}`;
      const item = await add(list, name, list === 'other-prayer-types' ? { requiresRakahCount: false } : {});
      expect(item).toMatchObject({ name, isDefault: false });
      if (list === 'other-prayer-types') expect(item.requiresRakahCount).toBe(false);

      await send(renameItem, { list, id: item.id, name: `${name} renamed` });
      expect((await listsApi.read(list)).find((i) => i.id === item.id)).toMatchObject({ name: `${name} renamed` });

      await send(removeItem, { list, id: item.id });
      expect((await listsApi.read(list, true)).some((i) => i.id === item.id)).toBe(false);

      // A built-in can't be renamed (the screen never offers it)
      const builtIn = (await listsApi.read(list)).find((i) => i.isDefault)!;
      expect(await fails(send(renameItem, { list, id: builtIn.id, name: `${builtIn.name} x` }))).toMatchObject({ status: 403 });
    }
  });

  it('a built-in name is caught before sending, and the API agrees', async () => {
    const items = await listsApi.read('dhikr-types', true);
    const builtIn = items.find((i) => i.isDefault)!;
    expect(nameProblem(builtIn.name.toUpperCase(), items)).toMatchObject({ kind: 'taken' });
    expect(await fails(add('dhikr-types', builtIn.name.toUpperCase()))).toMatchObject({ status: 409 });
  });

  it('one in use is archived, not removed, and comes back from Archived or when its name is added again', async () => {
    const name = `Ya Hayyu ya Qayyum ${stamp}`;
    const item = await add('dhikr-types', name);
    const log = await api.post<{ id: string }>('/tracking/dhikr', { dhikrTypeId: item.id, count: 33, date: day });
    expect((await listsApi.read('dhikr-types')).find((i) => i.id === item.id)).toMatchObject({ usageCount: 1 });

    // Remove: 409 ITEM_IN_USE with the count, and the handler archives it
    const inUse = await fails(send(removeItem, { list: 'dhikr-types', id: item.id }));
    expect(inUse).toMatchObject({ status: 409, code: 'ITEM_IN_USE', details: { usageCount: 1 } });
    await resolveConflict(removeItem, { list: 'dhikr-types', id: item.id }, inUse);
    expect((await listsApi.read('dhikr-types')).some((i) => i.id === item.id)).toBe(false);
    const archived = (await listsApi.read('dhikr-types', true)).find((i) => i.id === item.id)!;
    expect(archived).toMatchObject({ archivedAt: expect.any(String), usageCount: 1 });

    // Typed again: the screen offers it back; a create that got through anyway (another device) unarchives it
    expect(nameProblem(name.toLowerCase(), await listsApi.read('dhikr-types', true))).toMatchObject({ kind: 'archived', item: { id: item.id } });
    const again = { list: 'dhikr-types' as const, name: name.toLowerCase() };
    const dup = await fails(send(addItem, again));
    await resolveConflict(addItem, again, dup);
    expect((await listsApi.read('dhikr-types')).find((i) => i.id === item.id)).toMatchObject({ archivedAt: null });

    // Archive and Bring it back, as the screen does
    await send(archiveItem, { list: 'dhikr-types', id: item.id, at: new Date().toISOString() });
    await send(unarchiveItem, { list: 'dhikr-types', item: archived });
    expect((await listsApi.read('dhikr-types')).find((i) => i.id === item.id)).toMatchObject({ archivedAt: null });

    // Renamed while in use: the log shows the new name
    await send(renameItem, { list: 'dhikr-types', id: item.id, name: `${name} wa` });
    const logs = await api.get<{ items: { id: string; dhikrType?: { name: string } }[] }>('/tracking/dhikr', { params: { startDate: day, endDate: day } });
    expect(logs.items.find((l) => l.id === log.id)?.dhikrType).toMatchObject({ name: `${name} wa` });
  });
});
