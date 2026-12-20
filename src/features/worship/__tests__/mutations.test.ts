import { ApiError } from '@/api/errors';
import { worshipApi } from '@/api/worship';
import {
  addListItem,
  charityMutations,
  clearDhikr,
  fastingMutations,
  logDhikr,
  logOtherPrayer,
  logQuran,
  updateDhikr,
  updateOtherPrayer,
  updateQuran,
} from '../mutations';
import { today } from '@/features/shared/dates';
import type { OfflineMutationDefinition, OptimisticUpdate } from '@/sync';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

type OptimisticRow = { id: string };

const ctx = { clientId: 'local-1' };

/** Runs every optimistic update of a definition against a cache, keyed by JSON of the query key. */
function applyAll<V>(def: OfflineMutationDefinition<V, any>, vars: V, cache: Record<string, unknown>): Record<string, unknown> {
  const next = { ...cache };
  for (const u of (def.optimistic ?? []) as OptimisticUpdate<V>[]) {
    const key = JSON.stringify(u.queryKey(vars));
    if (key in next) next[key] = u.update(next[key], vars, ctx);
  }
  return next;
}

const k = (...parts: unknown[]) => JSON.stringify(parts);

describe('other prayers', () => {
  const vars = { date: '2026-12-12', otherPrayerTypeId: 'w', rakahs: 3, notes: '  ', typeName: 'Witr', requiresRakahCount: true };

  it('sends rakahs and leaves out an empty note', () => {
    expect(logOtherPrayer.request(vars, ctx).body).toEqual({ otherPrayerTypeId: 'w', date: '2026-12-12', rakahs: 3, notes: undefined });
    expect(logOtherPrayer.request({ ...vars, rakahs: null }, ctx).body).toMatchObject({ rakahs: undefined });
    expect(updateOtherPrayer.request({ ...vars, id: 'x', rakahs: null }, ctx)).toEqual({
      method: 'PUT',
      path: '/tracking/prayers/other/x',
      body: { otherPrayerTypeId: 'w', rakahs: null, notes: null },
    });
  });

  it('adds the row to the day straight away', () => {
    const cache = applyAll(logOtherPrayer, vars, { [k('prayers', 'other', '2026-12-12')]: [] });
    expect(cache[k('prayers', 'other', '2026-12-12')]).toEqual([
      expect.objectContaining({ id: 'local-1', rakahs: 3, otherPrayerType: expect.objectContaining({ name: 'Witr' }) }),
    ]);
  });
});

describe('quran', () => {
  const vars = {
    date: '2026-12-14',
    surahNumber: 18,
    surahName: 'Al-Kahf',
    quranActivityTypeId: 'r',
    versesCount: 10,
    juzzNumber: 15,
  };

  it('sends the surah number (the server fills the name)', () => {
    expect(logQuran.request(vars, ctx).body).toEqual({
      surahNumber: 18,
      quranActivityTypeId: 'r',
      versesCount: 10,
      juzzNumber: 15,
      date: '2026-12-14',
      notes: undefined,
    });
  });

  it('moves an edited reading between the months it left and joined', () => {
    const nov = k('quran', 'range', '2026-11-01', '2026-11-30');
    const decKey = (end: string) => k('quran', 'range', '2026-12-01', end);
    const t = today();
    const todayEnd = t.startsWith('2026-12') ? t : '2026-12-31';
    const row = { id: 'q', date: '2026-11-30', surahNumber: 18 };
    const cache = applyAll(updateQuran, { ...vars, id: 'q', date: '2026-12-01', prevDate: '2026-11-30' }, { [nov]: [row], [decKey(todayEnd)]: [] });
    expect(cache[nov]).toEqual([]);
    expect((cache[decKey(todayEnd)] as OptimisticRow[]).map((r) => r.id)).toEqual(['q']);
  });
});

describe('dhikr', () => {
  it('logs a count for the day and moves an edit to its new day', () => {
    const vars = { date: '2026-12-14', dhikrTypeId: 'i', typeName: 'Istighfar', count: 21 };
    expect(logDhikr.request(vars, ctx).body).toEqual({ dhikrTypeId: 'i', count: 21, date: '2026-12-14' });
    const d14 = k('dhikr', 'day', '2026-12-14');
    const d13 = k('dhikr', 'day', '2026-12-13');
    let cache: Record<string, unknown> = { [d14]: [], [d13]: [] };
    cache = applyAll(logDhikr, vars, cache);
    expect((cache[d14] as OptimisticRow[]).map((r) => r.id)).toEqual(['local-1']);
    cache = applyAll(updateDhikr, { ...vars, id: 'local-1', date: '2026-12-13', prevDate: '2026-12-14' }, cache);
    expect(cache[d14]).toEqual([]);
    expect((cache[d13] as OptimisticRow[]).map((r) => r.id)).toEqual(['local-1']);
    cache = applyAll(clearDhikr, { id: 'local-1', date: '2026-12-13' }, cache);
    expect(cache[d13]).toEqual([]);
  });
});

describe('fasts and giving', () => {
  it('posts each with its own type field', () => {
    const vars = { date: '2026-12-14', typeId: 't', typeName: 'Arafah', notes: 'Long day' };
    expect(fastingMutations.create.request(vars, ctx)).toMatchObject({
      method: 'POST',
      path: '/tracking/fasting',
      body: { fastingTypeId: 't', date: '2026-12-14', notes: 'Long day' },
    });
    expect(charityMutations.update.request({ ...vars, id: 'c' }, ctx)).toEqual({
      method: 'PUT',
      path: '/tracking/charity/c',
      body: { charityTypeId: 't', date: '2026-12-14', notes: 'Long day' },
    });
    expect(charityMutations.clear.request({ id: 'c', date: '2026-12-14' }, ctx)).toEqual({ method: 'DELETE', path: '/tracking/charity/c' });
  });

  it('keeps the same-day check up to date for fasts', () => {
    const day = k('fasting', 'day', '2026-12-14');
    const cache = applyAll(fastingMutations.create, { date: '2026-12-14', typeId: 't', typeName: 'Arafah', notes: null }, { [day]: [] });
    expect(cache[day]).toEqual([expect.objectContaining({ id: 'local-1', fastingTypeId: 't', fastingType: expect.objectContaining({ name: 'Arafah' }) })]);
  });
});

describe('adding to a list', () => {
  it('sends requiresRakahCount for other prayers only, and adds the item once', () => {
    expect(addListItem.request({ list: 'other-prayer-types', name: 'Tarawih', requiresRakahCount: false }, ctx).body).toEqual({
      name: 'Tarawih',
      requiresRakahCount: false,
    });
    expect(addListItem.request({ list: 'dhikr-types', name: 'Hasbunallah' }, ctx)).toMatchObject({ path: '/customization/dhikr-types', body: { name: 'Hasbunallah' } });
    const key = k('customization', 'dhikr-types');
    const cache = applyAll(addListItem, { list: 'dhikr-types' as const, name: 'Hasbunallah' }, { [key]: [{ id: 'srv', name: 'hasbunallah' }] });
    expect(cache[key]).toEqual([expect.objectContaining({ id: 'local-1', name: 'Hasbunallah', arabicText: null })]);
  });

  it('brings back an archived item with the same name, or uses the one already there', async () => {
    const vars = { list: 'fasting-types' as const, name: 'Dawud' };
    const error = new ApiError(409, 'DUPLICATE', 'x');
    const spy = jest.spyOn(worshipApi, 'fastingTypes').mockResolvedValue([{ id: 'old', name: 'dawud', isDefault: false, archivedAt: '2026-01-01' }]);
    await expect(addListItem.onConflict!(error, { request: addListItem.request(vars, ctx), vars })).resolves.toEqual({
      method: 'POST',
      path: '/customization/fasting-types/old/unarchive',
    });
    expect(spy).toHaveBeenCalledWith(true);
    spy.mockResolvedValue([{ id: 'cur', name: 'Dawud', isDefault: false, archivedAt: null }]);
    await expect(addListItem.onConflict!(error, { request: addListItem.request(vars, ctx), vars })).resolves.toEqual({
      resolved: true,
      data: expect.objectContaining({ id: 'cur' }),
    });
  });

  it('sends the item once more when the 409 names nothing on the list (the outbox tries a replaced write only once)', async () => {
    const vars = { list: 'fasting-types' as const, name: 'Dawud' };
    const error = new ApiError(409, 'DUPLICATE', 'x');
    jest.spyOn(worshipApi, 'fastingTypes').mockResolvedValue([{ id: 'other', name: 'Ayyam al-Bid', isDefault: false, archivedAt: null }]);
    const request = addListItem.request(vars, ctx);
    await expect(addListItem.onConflict!(error, { request, vars })).resolves.toEqual({ method: 'POST', path: request.path, body: request.body });
  });
});

describe('edits send their day only when it changed (review-m3b note 2)', () => {
  const quran = { surahNumber: 18, surahName: 'Al-Kahf', quranActivityTypeId: 'r', versesCount: 10, juzzNumber: 15, id: 'q' };

  it('quran', () => {
    expect(updateQuran.request({ ...quran, date: '2025-12-02', prevDate: '2025-12-02' }, ctx).body).not.toHaveProperty('date');
    expect(updateQuran.request({ ...quran, date: '2026-12-02', prevDate: '2025-12-02' }, ctx).body).toMatchObject({ date: '2026-12-02' });
    // Without the day it was on, the day is sent as before
    expect(updateQuran.request({ ...quran, date: '2026-12-02' }, ctx).body).toMatchObject({ date: '2026-12-02' });
  });

  it('dhikr', () => {
    const vars = { id: 'l', dhikrTypeId: 'i', typeName: 'Istighfar', count: 21 };
    expect(updateDhikr.request({ ...vars, date: '2025-12-02', prevDate: '2025-12-02' }, ctx).body).toEqual({ dhikrTypeId: 'i', count: 21 });
    expect(updateDhikr.request({ ...vars, date: '2026-12-03', prevDate: '2026-12-02' }, ctx).body).toEqual({ dhikrTypeId: 'i', count: 21, date: '2026-12-03' });
  });

  it('fasts and giving', () => {
    const vars = { id: 'c', typeId: 't', typeName: 'Arafah', notes: null };
    expect(fastingMutations.update.request({ ...vars, date: '2025-12-02', prevDate: '2025-12-02' }, ctx).body).toEqual({ fastingTypeId: 't', notes: null });
    expect(charityMutations.update.request({ ...vars, date: '2026-12-03', prevDate: '2026-12-02' }, ctx).body).toEqual({ charityTypeId: 't', date: '2026-12-03', notes: null });
  });
});
