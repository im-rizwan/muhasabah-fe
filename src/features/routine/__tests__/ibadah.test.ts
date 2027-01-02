import type { RoutineKind } from '@/api/routine';
import { canMove, partOf, partOfList } from '../ibadah';

const custom = (name: string, ibadah?: boolean) => partOf({ kind: 'CUSTOM', name, ibadah });

describe('where a habit stands on Today', () => {
  it('goes by its kind', () => {
    const at = (kind: RoutineKind) => partOf({ kind, name: 'Anything', ibadah: undefined });
    expect((['DHIKR', 'OTHER_PRAYER', 'FASTING', 'CHARITY'] as const).map(at)).toEqual(['ibadah', 'ibadah', 'ibadah', 'ibadah']);
    expect(at('QURAN')).toBe('quran');
    expect((['STUDY', 'SKILL', 'CUSTOM'] as const).map(at)).toEqual(['routine', 'routine', 'routine']);
  });
  it.each(['Pray Witr', 'Du’a before bed', 'ISTIGHFAR 100x', 'Salat al-Duha', 'Morning adhkar', 'Sadaqah'])('knows “%s”, written by themselves, by its name', (name) => {
    expect(custom(name)).toBe('ibadah');
  });
  it.each(['Drink 4 litres of water', 'Call my mother', 'Duality book', 'Meet Salahuddin', 'Walk', ''])('leaves “%s” in the routine', (name) => {
    expect(custom(name)).toBe('routine');
  });
  it('is theirs to say, both ways, but the Quran and the five prayers have places of their own', () => {
    expect(custom('Visit my parents', true)).toBe('ibadah');
    expect(custom('Pray Witr', false)).toBe('routine');
    expect(partOf({ kind: 'QURAN', name: 'Quran', ibadah: true })).toBe('quran');
    expect([canMove('QURAN'), canMove('PRAYERS'), canMove('DHIKR'), canMove('CUSTOM')]).toEqual([false, false, true, true]);
  });
  it('goes by the part of the app that a list of their own shows in', () => {
    expect((['salah', 'dhikr', 'fasting', 'giving', 'quran', 'health', null] as const).map((place) => partOfList({ place } as never))).toEqual(['ibadah', 'ibadah', 'ibadah', 'ibadah', 'quran', 'routine', 'routine']);
  });
});
