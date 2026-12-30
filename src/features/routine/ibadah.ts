import type { RoutineItem, RoutineKind } from '@/api/routine';
import type { OwnList } from '@/api/own';

/**
 * Where a habit stands on Today: with the five prayers ("Your other ibadah"),
 * with the Quran, or in the routine. The kind says it for most. What someone
 * wrote themselves has no kind to go by, so a few words in its name do, and
 * anyone can move any of them (`RoutineItem.ibadah`, asked in ItemSheet).
 */
export type TodayPart = 'ibadah' | 'quran' | 'routine';

const IBADAH: ReadonlySet<RoutineKind> = new Set(['DHIKR', 'OTHER_PRAYER', 'FASTING', 'CHARITY']);
/** Kinds with a place of their own on Today, whatever anyone would like: nothing to ask. */
const SETTLED: ReadonlySet<RoutineKind> = new Set(['PRAYERS', 'QURAN']);

/** Whole words, with the apostrophes and dashes taken out: "Du’a before bed", "Pray Witr", "salat al-duha". */
const WORDS =
  /(^| )(ibadah?|ibadat|worship|salah|salat|namaz|sunnah|sunnat|nafl|nawafil|rawatib|witr|duha|dhuha|chasht|ishraq|tahajjud|qiyam|tarawih|taraweeh|dua|duas|duaa|adhkar|azkar|dhikr|zikr|zikir|tasbih|tasbeeh|istighfar|salawat|durood|darood|itikaf|sadaqah|sadaqa|zakah|zakat)( |$)/;
const plain = (name: string) => name.toLowerCase().replace(/['’ʼ`‘]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** What the app takes it for until the person says otherwise. */
export const isIbadahByItself = ({ kind, name }: Pick<RoutineItem, 'kind' | 'name'>): boolean => IBADAH.has(kind) || (kind === 'CUSTOM' && WORDS.test(plain(name)));

/** Whether someone can choose where it stands. */
export const canMove = (kind: RoutineKind): boolean => !SETTLED.has(kind);

export function partOf(item: Pick<RoutineItem, 'kind' | 'name' | 'ibadah'>): TodayPart {
  if (item.kind === 'QURAN') return 'quran';
  return item.ibadah ?? isIbadahByItself(item) ? 'ibadah' : 'routine';
}

/** A list of the person's own goes by the part of the app it also shows in, which is theirs to choose. */
const LIST_PART: Record<string, TodayPart> = { salah: 'ibadah', dhikr: 'ibadah', fasting: 'ibadah', giving: 'ibadah', quran: 'quran' };
export const partOfList = (list: Pick<OwnList, 'place'>): TodayPart => (list.place ? (LIST_PART[list.place] ?? 'routine') : 'routine');
