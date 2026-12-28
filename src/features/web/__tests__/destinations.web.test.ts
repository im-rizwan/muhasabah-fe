import '@/smoke/__testutils__/web-mocks';
import * as nativeInset from '@/components/layout/tab-bar-inset';
import { ALL_DESTINATIONS, destinationFor, destinationLabel } from '../destinations';

describe('destinationFor', () => {
  it.each([
    ['/today', 'today'],
    ['/today/', 'today'],
    ['/plan/tasks', 'plan'],
    ['/worship', 'worship'],
    ['/quran/surah', 'worship'],
    ['/qibla', 'worship'],
    ['/growth/skill/abc', 'growth'],
    ['/rhythm/prayers', 'rhythm'],
    ['/settings/lists/foods', 'settings'],
    ['/account/delete/code', 'settings'],
    ['/prayer-times/adjust', 'settings'],
  ])('%s belongs to %s', (path, id) => expect(destinationFor(path)).toBe(id));

  it.each(['/', '/sign-in', '/todayish', '/settingsx', '/nowhere'])('%s belongs to none', (path) => expect(destinationFor(path)).toBeNull());

  it('labels the page, or names the app', () => {
    expect(destinationLabel('growth')).toBe('Growth');
    expect(destinationLabel(null)).toBe('Muhasabah');
  });

  it('has one row per destination, Settings last', () => {
    expect(ALL_DESTINATIONS.map((d) => d.id)).toEqual(['today', 'plan', 'worship', 'growth', 'rhythm', 'find', 'settings']);
  });
});

describe('tab-bar-inset on the web', () => {
  it('exports what the phone version exports, so screens that use it run on the web', () => {
    // Under the web preset `@/components/layout/tab-bar-inset` is the .web file; load the phone one by path
    const phone = jest.requireActual('@/components/layout/tab-bar-inset.ts') as Record<string, unknown>;
    expect(Object.keys(nativeInset).sort()).toEqual(Object.keys(phone).sort());
  });

  it('keeps content and toasts clear of the bar on phones, and has no bar beside the menu', () => {
    const inset = nativeInset.tabBarInset as unknown as (phone?: boolean, height?: number) => nativeInset.TabBarInset;
    expect(inset()).toEqual({ barBottom: 0, barHeight: 0, bottom: 48, toastBottom: 24 });
    expect(inset(true, 70)).toEqual({ barBottom: 12, barHeight: 70, toastBottom: 94, bottom: 110 });
  });
});
