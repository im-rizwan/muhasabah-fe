import type { AxiosResponse } from 'axios';
import { __setAdapterForTests } from '@/api/client';
import { Ledger, MemoryShelf } from '@/ledger/ledger';
import { localServer, type Asked } from '@/ledger/server';
import { localAdapter } from '@/ledger/server/adapter';
import { WORLD } from '@/ledger/world';
import { useAuthStore } from '@/store/auth';
import type { User } from '@/api/types';
import { setUp } from '@/smoke/__testutils__/app';
import { smokeAdapter, SMOKE_USER } from '@/smoke/__testutils__/server';

/** The real screens over the real on-device counting. */
export async function phone(at: Date, user: Partial<User> = {}) {
  jest.setSystemTime(at);
  const account = { ...SMOKE_USER, ...user } as User;
  await setUp({ user: account });
  const ledger = await Ledger.open(new MemoryShelf());
  let n = 0;
  const ask = (asked: Asked) => localServer({ ledger, userId: account.id, account: () => ({ id: account.id, email: account.email, isEmailVerified: true, lastLoginAt: account.lastLoginAt, isActive: true, createdAt: account.createdAt, updatedAt: account.updatedAt }), world: WORLD })(asked);
  const send = async <T,>(method: Asked['method'], path: string, body?: unknown, query?: Record<string, unknown>): Promise<T> => {
    const { status, body: b } = await ask({ method, path, body, query, key: method === 'POST' ? `seed-${(n += 1)}` : undefined });
    if (status >= 400) throw new Error(`${method} ${path}: ${JSON.stringify(b)}`);
    return (b as { data: T } | null)?.data as T;
  };
  ledger.about.set('me', { changed: 1, name: 'Aisha', age: 29, born: null, sex: account.sex ?? null, timeAhead: false, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86, timezone: 'Asia/Kolkata', onboarded: true, times: null });
  await send('PUT', '/prayer-times/config', { calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI' });
  __setAdapterForTests(localAdapter(ask, smokeAdapter as (c: any) => Promise<AxiosResponse>));
  const habit = async (body: object, startDate: string) => (await send<{ id: string }>('POST', '/routine/items', { kind: 'CUSTOM', name: 'Read', unit: 'PAGES', target: 5, startDate, ...body })).id;
  return { ledger, send, habit, user: () => useAuthStore.getState().user, tick: (id: string, d: string, amount = 1) => send('PUT', `/routine/items/${id}/days/${d}`, { amount }) };
}
