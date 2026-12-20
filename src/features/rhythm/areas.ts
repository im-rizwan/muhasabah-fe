import type { IconName } from '@/components/ui/Icon';
import type { InsightArea } from '@/api/rhythm';

/** The six reports "Look closer" opens (RH-Report-*). */
export type ReportId = 'prayer' | 'quran' | 'worship' | 'growth' | 'health' | 'tasks';

export const REPORT_IDS: ReportId[] = ['prayer', 'quran', 'worship', 'growth', 'health', 'tasks'];

export const isReportId = (v: unknown): v is ReportId => typeof v === 'string' && (REPORT_IDS as string[]).includes(v);

export const REPORTS: Record<ReportId, { title: string; icon: IconName }> = {
  prayer: { title: 'Prayer', icon: 'salah' },
  quran: { title: 'Quran', icon: 'quran' },
  worship: { title: 'Dhikr, fasts and giving', icon: 'dhikr' },
  growth: { title: 'Study and skills', icon: 'learn' },
  health: { title: 'Health', icon: 'health' },
  tasks: { title: 'Intentions and tasks', icon: 'tasks' },
};

export interface AreaInfo {
  area: InsightArea;
  /** The chip's word and the week grid's row name. */
  label: string;
  /** "Nothing logged for Quran, giving or skills that day." (RH-Day) */
  lower: string;
  icon: IconName;
  report: ReportId;
}

/** The nine areas, in the order the chips, the week grid and the day sheet list them. */
export const AREAS: AreaInfo[] = [
  { area: 'prayer', label: 'Prayer', lower: 'prayer', icon: 'salah', report: 'prayer' },
  { area: 'quran', label: 'Quran', lower: 'Quran', icon: 'quran', report: 'quran' },
  { area: 'dhikr', label: 'Dhikr', lower: 'dhikr', icon: 'dhikr', report: 'worship' },
  { area: 'fasting', label: 'Fasts', lower: 'fasts', icon: 'fasting', report: 'worship' },
  { area: 'charity', label: 'Giving', lower: 'giving', icon: 'charity', report: 'worship' },
  { area: 'study', label: 'Study', lower: 'study', icon: 'learn', report: 'growth' },
  { area: 'skills', label: 'Skills', lower: 'skills', icon: 'learn', report: 'growth' },
  { area: 'health', label: 'Health', lower: 'health', icon: 'health', report: 'health' },
  { area: 'tasks', label: 'Tasks', lower: 'tasks', icon: 'tasks', report: 'tasks' },
];

export const areaInfo = (area: InsightArea): AreaInfo => AREAS.find((a) => a.area === area)!;

/** The chip row's filter: everything, or one area. */
export type Filter = 'all' | InsightArea;
