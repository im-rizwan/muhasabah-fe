import { monthName, monthOf, today, weekStart, type Day } from '@/features/shared/dates';

/** Fasts and giving: a log is one act on a day, of a type from the person's list. */
export interface ActLog {
  id: string;
  typeId: string;
  typeName: string;
  date: Day;
  notes?: string | null;
}

export interface ActGroup {
  title: string;
  items: ActLog[];
}

/**
 * FC-Fasts: "This week" (from Monday), then "Earlier in December" for the rest of
 * this month, then one group per older month ("November"). Newest first.
 */
export function groupActs(logs: ActLog[], now: Date = new Date()): ActGroup[] {
  const t = today(now);
  const thisWeek = weekStart(t);
  const thisMonth = monthOf(t);
  const sorted = [...logs].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const groups: ActGroup[] = [];
  const push = (title: string, log: ActLog) => {
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.items.push(log);
    else groups.push({ title, items: [log] });
  };
  for (const log of sorted) {
    const month = monthOf(log.date);
    if (log.date >= thisWeek && log.date <= t) push('This week', log);
    else if (month === thisMonth) push(`Earlier in ${monthName(month)}`, log);
    else push(monthName(month), log);
  }
  return groups;
}

/** "Showing December and November", "Showing December, November and October". */
export function showingCaption(months: string[]): string {
  const names = months.map(monthName);
  if (names.length <= 1) return `Showing ${names[0] ?? ''}`.trim();
  return `Showing ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export interface ActCopy {
  /** Section words. */
  logButton: string;
  sheetTitle: string;
  chipsHeading: string;
  notePlaceholder: string;
  saveLabel: string;
  monthStat: (month: string) => string;
  yearStat: string;
  emptyTitle: string;
  emptyBody: string;
  addTitle: string;
  addBody: string;
  addButton: string;
  icon: 'fasting' | 'charity';
  /** "Fast logged for today", "Sadaqah logged". */
  loggedToast: (typeName: string, day: Day, now?: Date) => string;
  /** Offline the toast is shorter, as FC-Offline shows. */
  loggedToastOffline: (typeName: string) => string;
  clearedToast: string;
  editTitle: (typeName: string, dayText: string) => string;
}

export const FAST_COPY: ActCopy = {
  logButton: 'Log a fast',
  sheetTitle: 'Log a fast',
  chipsHeading: 'Which fast',
  notePlaceholder: 'How it went, if you want to remember',
  saveLabel: 'Save fast',
  monthStat: (month) => `Fasts in ${monthName(month)}`,
  yearStat: 'Fasts this year',
  emptyTitle: 'No fasts here yet',
  emptyBody: 'When you fast, log it here. Sunnah, make-up and Ramadan fasts all count, and you can add one for any past day.',
  // PROPOSED: no design for adding a fasting type; words follow OP-Add-type and DK-Add-type.
  addTitle: 'Add a fast',
  addBody: 'A fast you keep that isn’t on the list.',
  addButton: 'Add fast',
  icon: 'fasting',
  loggedToast: (_name, day, now) => (day === today(now) ? 'Fast logged for today' : 'Fast logged'),
  loggedToastOffline: () => 'Fast logged',
  // PROPOSED
  clearedToast: 'Fast cleared',
  // FC-Fast-edit titles the sheet with the day alone.
  editTitle: (_name, dayText) => dayText,
};

export const GIVING_COPY: ActCopy = {
  logButton: 'Log giving',
  sheetTitle: 'Log giving',
  chipsHeading: 'What kind',
  notePlaceholder: 'For whom or why, if you want to remember',
  saveLabel: 'Save',
  monthStat: () => 'Acts of giving',
  yearStat: 'This year',
  emptyTitle: 'Nothing logged yet',
  emptyBody: 'Sadaqah, zakat, time or a kind word. Log what you gave, without amounts. Only you can see it.',
  // PROPOSED: no design for adding a kind of giving; words follow OP-Add-type and DK-Add-type.
  addTitle: 'Add a kind of giving',
  addBody: 'A way you give that isn’t on the list.',
  addButton: 'Add',
  icon: 'charity',
  // PROPOSED: FC-Giving shows no toast; this follows "Witr logged".
  loggedToast: (name) => `${name} logged`,
  loggedToastOffline: (name) => `${name} logged`,
  // PROPOSED
  clearedToast: 'Giving cleared',
  editTitle: (name, dayText) => `${name}, ${dayText}`,
};

/** A fast or a giving log as the list shows it: the type's name from the log, else from the list. */
export function actLogOf(
  log: { id: string; date: string; notes?: string | null; fastingTypeId?: string; charityTypeId?: string; fastingType?: { name: string }; charityType?: { name: string } },
  types: { id: string; name: string }[] | undefined
): ActLog {
  const typeId = log.fastingTypeId ?? log.charityTypeId ?? '';
  const typeName = log.fastingType?.name ?? log.charityType?.name ?? types?.find((t) => t.id === typeId)?.name ?? '';
  return { id: log.id, typeId, typeName, date: log.date.slice(0, 10), notes: log.notes ?? null };
}
