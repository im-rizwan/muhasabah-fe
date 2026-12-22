import 'react-native-gesture-handler/jestSetup';
import { fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { growthApi, type StudyLog } from '@/api/growth';
import { useToastStore } from '@/components/ui/Toast';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { monthName, monthOf, shiftDay, shiftMonth, today } from '@/features/shared/dates';
import { showingCaption } from '@/features/shared/MonthHistory';
import { StudySection } from '../study/ui/StudySection';
import { clearCache, page, renderSection } from '../__testutils__/render';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

/** The mocked TextInput's focus(), shared by every input under Jest. */
const nativeFocus = jest.requireActual('react-native/jest/MockNativeMethods').default.focus as jest.Mock;

const subjects = [
  { id: 's1', name: 'Tafsir', isDefault: true },
  { id: 's2', name: 'Hadith', isDefault: true },
];
const modes = [
  { id: 'm1', name: 'With a teacher', isDefault: true },
  { id: 'm2', name: 'Book', isDefault: true },
];
const t = today();
const at = (day: string) => `${day}T00:00:00.000Z`;

function serve(logs: StudyLog[]) {
  jest.spyOn(growthApi, 'studyLogs').mockResolvedValue(page(logs));
}

beforeEach(() => {
  jest.spyOn(growthApi, 'studySubjects').mockResolvedValue(subjects);
  jest.spyOn(growthApi, 'studyModes').mockResolvedValue(modes);
});
afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  useToastStore.setState({ current: null });
  jest.restoreAllMocks();
});

it('shows the empty state and logs study with Undo', async () => {
  serve([]);
  await renderSection(<StudySection />);
  expect(await screen.findByText('No study logged yet')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Log study' }));
  expect(screen.getByText('What you studied')).toBeTruthy();
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Hadith' }));
  await fireEvent.press(screen.getByRole('button', { name: 'How long, 15 minutes more' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(outbox.entries[0]).toMatchObject({
    method: 'POST',
    path: '/tracking/islamic-study',
    body: { subjectId: 's2', studyModeId: 'm1', durationMins: 45, date: t },
  });
  expect(useToastStore.getState().current).toMatchObject({ message: '45 min of Hadith logged', action: 'Undo' });
  expect(await screen.findByText(`Studied in ${monthName(monthOf(t))}`)).toBeTruthy();
  expect(screen.getByText('With a teacher · 45 min')).toBeTruthy();
});

it('says it was saved on this device while offline', async () => {
  serve([]);
  await renderSection(<StudySection />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Log study' }));
  markUnreachable();
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(useToastStore.getState().current?.message).toBe('Study logged · saved on this device, will sync');
});

it('lists by day with the totals, and edits and clears a log', async () => {
  serve([
    { id: 'a', subjectId: 's1', subject: subjects[0], studyModeId: 'm1', studyMode: modes[0], durationMins: 45, date: at(t) },
    { id: 'b', subjectId: 's2', subject: subjects[1], studyModeId: 'm2', studyMode: modes[1], durationMins: 90, date: at(shiftDay(t, -1)) },
  ]);
  await renderSection(<StudySection />);
  expect(await screen.findByText('This week')).toBeTruthy();
  expect(screen.getByText('Book · 1 hr 30 min')).toBeTruthy();
  expect(screen.getByText('Subjects this year')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /Tafsir/ }));
  expect(screen.getByText('Tafsir, today')).toBeTruthy();
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Book' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/tracking/islamic-study/a', body: { studyModeId: 'm2', notes: null } });
  expect(useToastStore.getState().current).toMatchObject({ message: 'Changes saved', action: 'Undo' });

  await fireEvent.press(screen.getByRole('button', { name: /Tafsir/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Clear this log' }));
  expect(outbox.entries.at(-1)).toMatchObject({ method: 'DELETE', path: '/tracking/islamic-study/a' });
  expect(useToastStore.getState().current).toMatchObject({ message: 'Study log cleared', action: 'Undo' });
});

it('keeps Save enabled with a note too long, as GR-Study-note-error draws it, and sends nothing', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  serve([]);
  await renderSection(<StudySection />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Log study' }));
  await fireEvent.changeText(screen.getByLabelText('Note'), 'x'.repeat(513));
  expect(screen.getByText('Notes can be up to 500 characters. This one is 513.')).toBeTruthy();
  const save = screen.getByRole('button', { name: 'Save' });
  expect(save).not.toBeDisabled();
  nativeFocus.mockClear();
  await fireEvent.press(save);
  // Nothing sent; the note takes focus to be cut down, and a screen reader hears why
  expect(outbox.pendingCount).toBe(0);
  expect(nativeFocus).toHaveBeenCalled();
  expect(announce).toHaveBeenCalledWith('Notes can be up to 500 characters. This one is 513.');
  expect(screen.getByLabelText('Note')).toBeTruthy();
});

describe('older months (QR-History paging)', () => {
  const cur = monthOf(t);
  const mid = (m: string) => `${m}-15`;

  it('hides an older month until “Show …”, skipping a month with nothing, then names the months on show', async () => {
    const older = shiftMonth(cur, -2);
    serve([
      { id: 'a', subjectId: 's1', subject: subjects[0], studyModeId: 'm1', studyMode: modes[0], durationMins: 45, date: at(t) },
      { id: 'b', subjectId: 's2', subject: subjects[1], studyModeId: 'm2', studyMode: modes[1], durationMins: 90, date: at(mid(older)) },
    ]);
    await renderSection(<StudySection />);
    expect(await screen.findByText('With a teacher · 45 min')).toBeTruthy();
    expect(screen.queryByText('Book · 1 hr 30 min')).toBeNull();
    expect(screen.queryByText(/^Showing/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: `Show ${monthName(older)}` }));
    expect(await screen.findByText('Book · 1 hr 30 min')).toBeTruthy();
    expect(screen.getByText(showingCaption([cur, shiftMonth(cur, -1), older]))).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Show / })).toBeNull();
  });

  it('opens on the nearest month with entries when this month has none', async () => {
    const last = shiftMonth(cur, -1);
    serve([{ id: 'b', subjectId: 's2', subject: subjects[1], studyModeId: 'm2', studyMode: modes[1], durationMins: 90, date: at(mid(last)) }]);
    await renderSection(<StudySection />);
    expect(await screen.findByText('Book · 1 hr 30 min')).toBeTruthy();
    expect(screen.getByText(`Showing ${monthName(cur)} and ${monthName(last)}`)).toBeTruthy();
  });
});

it('types a time, and adds a subject from the + chip', async () => {
  serve([]);
  await renderSection(<StudySection />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Log study' }));
  await fireEvent.press(screen.getByRole('button', { name: 'How long, 30 min' }));
  await fireEvent.changeText(await screen.findByLabelText('Minutes'), '100');
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(await screen.findByRole('button', { name: 'How long, 1 hr 40 min' })).toBeTruthy();
  const adds = screen.getAllByRole('togglebutton', { name: 'Add' });
  await fireEvent.press(adds[0]!);
  expect(await screen.findByText('Add a subject')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Aqeedah');
  await fireEvent.press(screen.getByRole('button', { name: 'Add subject' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/customization/islamic-study-subjects', body: { name: 'Aqeedah' } });
  expect(await screen.findByRole('togglebutton', { name: 'Aqeedah' })).toBeTruthy();
});

it('opens the log sheet straight away when asked', async () => {
  serve([]);
  const onStarted = jest.fn();
  await renderSection(<StudySection startLogging="1" onStarted={onStarted} />);
  expect(await screen.findByText('What you studied')).toBeTruthy();
  expect(onStarted).toHaveBeenCalled();
});
