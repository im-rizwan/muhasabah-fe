import '@/features/shared/__testutils__/mid-month';
import 'react-native-gesture-handler/jestSetup';
import { fireEvent, screen, within } from '@testing-library/react-native';
import { intentionKeys, intentionsApi, type Intention, type IntentionHold, type Task, type TaskReference } from '@/api/intentions';
import { rhythmApi } from '@/api/rhythm';
import { queryClient } from '@/api/query-client';
import { useToastStore } from '@/components/ui/Toast';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { longDay, monthName, monthOf, shiftDay, shiftMonth, today } from '@/features/shared/dates';
import { weekOf } from '../intentions/logic';
import { AllIntentionsScreen } from '../intentions/ui/AllIntentionsScreen';
import { IntentionsSection } from '../intentions/ui/IntentionsSection';
import { TasksScreen } from '../intentions/ui/TasksScreen';
import { TasksSection } from '../intentions/ui/TasksSection';
import { clearCache, page, renderSection } from '../__testutils__/render';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: () => true, setParams: jest.fn() },
}));

const t = today();
const at = (day: string) => `${day}T00:00:00.000Z`;
const week = weekOf(t);

const statuses: TaskReference[] = [
  { id: 's1', name: 'NOT_STARTED', label: 'Not started', sortOrder: 1 },
  { id: 's2', name: 'IN_PROGRESS', label: 'In progress', sortOrder: 2 },
  { id: 's3', name: 'COMPLETED', label: 'Completed', sortOrder: 3 },
];
const priorities: TaskReference[] = [
  { id: 'p1', name: 'LOW', label: 'Low', sortOrder: 1 },
  { id: 'p2', name: 'MEDIUM', label: 'Medium', sortOrder: 2 },
  { id: 'p3', name: 'HIGH', label: 'High', sortOrder: 3 },
];

const gentle: Intention = { id: 'i1', name: 'Be gentle at home', archivedAt: null, usageCount: 3 };
const knowledge: Intention = { id: 'i2', name: 'Seek knowledge for the sake of Allah', archivedAt: null, usageCount: 0 };
const old: Intention = { id: 'i3', name: 'Walk after Fajr', archivedAt: '2026-11-01T00:00:00.000Z', usageCount: 2 };

const holdWeek: IntentionHold = { id: 'h1', intentionId: 'i1', startDate: at(week.startDate), endDate: at(week.endDate), date: at(week.startDate), notes: null };

const call: Task = { id: 'task1', title: 'Call Nani about Sunday', date: at(t), intentionId: 'i1', taskStatusId: 's1', taskPriorityId: 'p2', notes: null };
const bill: Task = { id: 'task2', title: 'Pay the electricity bill', date: at(t), intentionId: null, taskStatusId: 's3', taskPriorityId: 'p2', notes: null };
const tomorrowTask: Task = { id: 'task3', title: 'Send Zainab the reading list', date: at(shiftDay(t, 1)), intentionId: 'i1', taskStatusId: 's1', taskPriorityId: 'p3', notes: null };
const lastWeek: Task = { id: 'task4', title: 'Renew the car insurance', date: at(shiftDay(t, -6)), intentionId: null, taskStatusId: 's3', taskPriorityId: 'p2', notes: null };

interface Served {
  intentions?: Intention[];
  holdsNow?: IntentionHold[];
  holds?: IntentionHold[];
  tasks?: Task[];
}

/** Serves the API: holds and tasks are filtered by the range asked for, as the server does. */
function serve({ intentions = [], holdsNow, holds = [], tasks = [] }: Served) {
  jest.spyOn(intentionsApi, 'intentions').mockResolvedValue(intentions);
  jest.spyOn(intentionsApi, 'holds').mockImplementation(async (p) => page(p.startDate ? (holdsNow ?? holds) : holds));
  jest.spyOn(intentionsApi, 'tasks').mockImplementation(async (p) =>
    page(tasks.filter((x) => (!p.startDate || x.date.slice(0, 10) >= p.startDate) && (!p.endDate || x.date.slice(0, 10) <= p.endDate)))
  );
  jest.spyOn(intentionsApi, 'taskStatuses').mockResolvedValue(statuses);
  jest.spyOn(intentionsApi, 'taskPriorities').mockResolvedValue(priorities);
}

afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  mockPush.mockReset();
  useToastStore.setState({ current: null });
  jest.restoreAllMocks();
});

describe('Plan › Intentions', () => {
  it('starts with an intention when there is nothing yet', async () => {
    serve({});
    await renderSection(<IntentionsSection />);
    expect(await screen.findByText('Start with an intention')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Write an intention' }));
    await fireEvent.changeText(screen.getByLabelText('Your intention'), 'a');
    await fireEvent.press(screen.getByRole('button', { name: 'Save intention' }));
    expect(screen.getByText('Write at least 2 characters')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Your intention'), '  Pray  on time ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save intention' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/customization/intentions', body: { name: 'Pray on time' } });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Intention saved', action: 'Undo' });
  });

  it('shows what is held now and the way to every intention', async () => {
    serve({ intentions: [gentle, knowledge, old], holds: [holdWeek], tasks: [call, bill] });
    await renderSection(<IntentionsSection />);
    expect(await screen.findByText('Holding now')).toBeTruthy();
    expect(await screen.findByText(/^This week, .* · 2 tasks$/)).toBeTruthy();
    // Everyday tasks are a section of their own
    expect(screen.queryByText('Call Nani about Sunday')).toBeNull();
    // Archived ones aren't counted
    expect(within(screen.getByRole('button', { name: /All your intentions/ })).getByText('2')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /All your intentions/ }));
    expect(mockPush).toHaveBeenCalledWith('/plan/intentions');
  });

  it('keeps Add task enabled with a note too long, but sends nothing (GR-Study-note-error)', async () => {
    const nativeFocus = jest.requireActual('@react-native/jest-preset/jest/MockNativeMethods').default.focus as jest.Mock;
    serve({ intentions: [gentle], tasks: [] });
    await renderSection(<TasksSection />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add a task' }));
    await fireEvent.changeText(screen.getByLabelText('Task'), 'Call Nani');
    await fireEvent.press(screen.getByRole('button', { name: 'An intention, importance or a note' }));
    await fireEvent.changeText(screen.getByLabelText('Note'), 'x'.repeat(501));
    expect(screen.getByRole('button', { name: 'Add task' })).not.toBeDisabled();
    nativeFocus.mockClear();
    await fireEvent.press(screen.getByRole('button', { name: 'Add task' }));
    expect(outbox.pendingCount).toBe(0);
    expect(nativeFocus).toHaveBeenCalled();
  });

  it('adds a task for an intention, and asks for a name first', async () => {
    serve({ intentions: [gentle, knowledge], tasks: [] });
    await renderSection(<TasksSection />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add a task' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add task' }));
    expect(screen.getByText('Give the task a name')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Task'), 'Help Zainab with her project');
    await fireEvent.press(screen.getByRole('button', { name: 'An intention, importance or a note' }));
    await fireEvent.press(screen.getByLabelText('For which intention, if any'));
    await fireEvent.press(await screen.findByRole('radio', { name: /Be gentle at home/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Choose' }));
    await fireEvent.press(await screen.findByRole('radio', { name: 'High' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add task' }));
    expect(outbox.entries[0]).toMatchObject({
      method: 'POST',
      path: '/tracking/tasks',
      body: { title: 'Help Zainab with her project', date: t, intentionId: 'i1', taskStatusId: 's1', taskPriorityId: 'p3' },
    });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Task added', action: 'Undo' });
    expect(await screen.findByText('Be gentle at home · High')).toBeTruthy();
  });

  it('marks a task done with Undo, and clears one', async () => {
    serve({ intentions: [gentle], tasks: [call] });
    await renderSection(<TasksSection />);
    await fireEvent.press(await screen.findByRole('button', { name: /Call Nani about Sunday/ }));
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Done' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/tracking/tasks/task1', body: { taskStatusId: 's3', intentionId: 'i1' } });
    const toast = useToastStore.getState().current!;
    // IN-Task-done names the task
    expect(toast).toMatchObject({ message: '“Call Nani about Sunday” marked done', action: 'Undo' });
    toast.onAction!();
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', path: '/tracking/tasks/task1', body: { taskStatusId: 's1' } });

    await fireEvent.press(await screen.findByRole('button', { name: /Call Nani about Sunday/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Clear this task' }));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'DELETE', path: '/tracking/tasks/task1' });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Task cleared', action: 'Undo' });
  });

  it('holds an intention for this week', async () => {
    serve({ intentions: [gentle, knowledge], holds: [] });
    await renderSection(<IntentionsSection />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Hold an intention' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Hold this intention' }));
    expect(screen.getByText('Choose an intention to hold')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: /Seek knowledge/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Hold this intention' }));
    expect(outbox.entries[0]).toMatchObject({
      method: 'POST',
      path: '/tracking/intentions',
      body: { intentionId: 'i2', startDate: week.startDate, endDate: week.endDate, date: t },
    });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Holding “Seek knowledge for the sake of Allah”', action: 'Undo' });
  });

  it('holds a new intention written from the hold sheet', async () => {
    serve({ intentions: [gentle] });
    await renderSection(<IntentionsSection />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Hold an intention' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Write a new one' }));
    await fireEvent.changeText(await screen.findByLabelText('Your intention'), 'Smile more');
    await fireEvent.press(screen.getByRole('button', { name: 'Save intention' }));
    expect(await screen.findByRole('radio', { name: /Smile more/, checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'Today' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Hold this intention' }));
    const [create, hold] = outbox.entries;
    expect(create).toMatchObject({ method: 'POST', path: '/customization/intentions', body: { name: 'Smile more' } });
    expect(hold).toMatchObject({ method: 'POST', path: '/tracking/intentions', body: { intentionId: create!.clientId, startDate: t, endDate: t } });
  });

  it('ends a held intention today', async () => {
    serve({ intentions: [gentle], holds: [holdWeek] });
    await renderSection(<IntentionsSection />);
    await fireEvent.press(await screen.findByRole('button', { name: /^Be gentle at home/ }));
    if (week.endDate === t) {
      expect(screen.queryByRole('button', { name: 'End it today' })).toBeNull();
      return;
    }
    await fireEvent.press(screen.getByRole('button', { name: 'End it today' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/tracking/intentions/h1', body: { intentionId: 'i1', startDate: week.startDate, endDate: t } });
    expect(useToastStore.getState().current).toMatchObject({ message: '“Be gentle at home” ends today', action: 'Undo' });
  });

  it('counts tasks on a held intention only once every hold is read (review m4b 2)', async () => {
    serve({ intentions: [gentle], holds: [holdWeek] });
    // Every hold comes back late; what's held today comes at once
    let everyHold: (v: ReturnType<typeof page<IntentionHold>>) => void = () => undefined;
    const late = new Promise<ReturnType<typeof page<IntentionHold>>>((r) => (everyHold = r));
    jest.spyOn(intentionsApi, 'holds').mockImplementation((p) => (p.startDate ? Promise.resolve(page([holdWeek])) : late));
    await renderSection(<IntentionsSection />);
    expect(await screen.findByText(/^This week, \d/)).toBeTruthy();
    // usageCount 3 less no holds read would say 3 tasks: nothing is said instead
    expect(screen.queryByText(/ · \d+ tasks?$/)).toBeNull();
    everyHold(page([holdWeek]));
    expect(await screen.findByText(/^This week, .* · 2 tasks$/)).toBeTruthy();
  });

  it('counts a new hold on its intention at once, so its tasks don’t dip', async () => {
    serve({ intentions: [gentle, knowledge], holds: [] });
    await renderSection(<IntentionsSection />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Hold an intention' }));
    await fireEvent.press(screen.getByRole('radio', { name: /Be gentle at home/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Hold this intention' }));
    expect(queryClient.getQueryData<Intention[]>(intentionKeys.list)?.find((i) => i.id === 'i1')?.usageCount).toBe(4);
    expect(await screen.findByText(/^This week, .* · 3 tasks$/)).toBeTruthy();
  });

  it('keeps an open-ended hold open when it is edited (review m4b 3)', async () => {
    const since = shiftDay(t, -3);
    const open: IntentionHold = { id: 'h2', intentionId: 'i1', startDate: at(since), endDate: null, date: at(since), notes: null };
    serve({ intentions: [gentle], holds: [open] });
    await renderSection(<IntentionsSection />);
    await fireEvent.press(await screen.findByRole('button', { name: /^Be gentle at home/ }));
    expect(screen.getByText(`From ${longDay(since)}`)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(/Note/), 'Every evening');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/tracking/intentions/h2', body: { startDate: since, endDate: null, notes: 'Every evening' } });
    useToastStore.getState().current!.onAction!();
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', path: '/tracking/intentions/h2', body: { startDate: since, endDate: null, notes: null } });
  });

  it('opens the Hold sheet when reached from Today', async () => {
    serve({ intentions: [gentle] });
    const started = jest.fn();
    await renderSection(<IntentionsSection startLogging="hold" onStarted={started} />);
    expect(await screen.findByRole('button', { name: 'Hold this intention' })).toBeTruthy();
    expect(started).toHaveBeenCalled();
  });
});

// Day one is read once and kept; it says nothing about the connection
beforeEach(() => void jest.spyOn(rhythmApi, 'firstDay').mockResolvedValue({ date: null }));

describe('offline (PROPOSED: what takes something off screen or changes it keeps its Undo)', () => {
  it('“Task marked done” follows IN-Offline: the check, no Undo', async () => {
    serve({ intentions: [gentle], tasks: [call] });
    await renderSection(<TasksSection />);
    markUnreachable();
    await fireEvent.press(await screen.findByRole('button', { name: /Call Nani about Sunday/ }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Done' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(useToastStore.getState().current).toMatchObject({ message: 'Task marked done · saved on this device, will sync', icon: 'check' });
    expect(useToastStore.getState().current?.action).toBeUndefined();
  });

  it('an edit to a task keeps its Undo', async () => {
    serve({ intentions: [gentle], tasks: [call] });
    await renderSection(<TasksSection />);
    markUnreachable();
    await fireEvent.press(await screen.findByRole('button', { name: /Call Nani about Sunday/ }));
    await fireEvent.press(screen.getByRole('radio', { name: 'High' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(useToastStore.getState().current).toMatchObject({ message: 'Changes saved · saved on this device, will sync', action: 'Undo' });
  });

  it('“ends today” keeps its Undo', async () => {
    serve({ intentions: [gentle], holds: [holdWeek] });
    await renderSection(<IntentionsSection />);
    markUnreachable();
    await fireEvent.press(await screen.findByRole('button', { name: /^Be gentle at home/ }));
    if (week.endDate === t) return;
    await fireEvent.press(screen.getByRole('button', { name: 'End it today' }));
    expect(useToastStore.getState().current).toMatchObject({ message: '“Be gentle at home” ends today · saved on this device, will sync', action: 'Undo' });
  });

  it('an archived intention keeps its Undo', async () => {
    serve({ intentions: [gentle, knowledge], holds: [holdWeek] });
    await renderSection(<AllIntentionsScreen />);
    markUnreachable();
    await fireEvent.press(await screen.findByRole('button', { name: /^Be gentle at home/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Archive intention' }));
    expect(useToastStore.getState().current).toMatchObject({ message: '“Be gentle at home” archived · saved on this device, will sync', action: 'Undo' });
  });
});

describe('All your intentions', () => {
  it('lists them with how they are used, and archives one in use', async () => {
    serve({ intentions: [gentle, knowledge, old], holds: [holdWeek] });
    await renderSection(<AllIntentionsScreen />);
    expect(await screen.findByText('Holding this week · 2 tasks')).toBeTruthy();
    expect(screen.getByText('Not held yet')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Be gentle at home/ }));
    expect(screen.getByText('This one can’t be removed yet')).toBeTruthy();
    expect(screen.getByText(/It’s linked to 2 tasks and was held once\./)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Archive intention' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/customization/intentions/i1/archive' });
    expect(useToastStore.getState().current).toMatchObject({ message: '“Be gentle at home” archived', action: 'Undo' });
  });

  it('removes one nothing uses, and rewords another', async () => {
    serve({ intentions: [gentle, knowledge] });
    await renderSection(<AllIntentionsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: /^Seek knowledge/ }));
    expect(screen.getByText('Not linked to any task or hold yet, so it can be removed.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove intention' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'DELETE', path: '/customization/intentions/i2' });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Removed “Seek knowledge for the sake of Allah”', action: 'Undo' });

    await fireEvent.press(await screen.findByRole('button', { name: /^Be gentle at home/ }));
    await fireEvent.changeText(screen.getByLabelText('Your intention'), 'Be gentle and patient at home');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', path: '/customization/intentions/i1', body: { name: 'Be gentle and patient at home' } });
  });

  it('brings an archived one back, and offers it when its words are written again', async () => {
    serve({ intentions: [gentle, old] });
    await renderSection(<AllIntentionsScreen />);
    expect(await screen.findByText('Archived')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Write a new one' }));
    await fireEvent.changeText(screen.getByLabelText('Your intention'), 'walk after fajr');
    await fireEvent.press(screen.getByRole('button', { name: 'Save intention' }));
    expect(screen.getByText('You archived this one earlier')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Bring it back' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/customization/intentions/i3/unarchive' });
    expect(useToastStore.getState().current).toMatchObject({ message: '“Walk after Fajr” is back' });
  });

  it('refuses words already on the list', async () => {
    serve({ intentions: [gentle] });
    await renderSection(<AllIntentionsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Write a new one' }));
    await fireEvent.changeText(screen.getByLabelText('Your intention'), 'be gentle at HOME');
    await fireEvent.press(screen.getByRole('button', { name: 'Save intention' }));
    expect(screen.getByText('You already have this intention')).toBeTruthy();
    expect(outbox.entries).toHaveLength(0);
  });
});

describe('Plan › Tasks', () => {
  it('shows what is still to do from before, today and the days ahead, each once', async () => {
    serve({ intentions: [gentle], tasks: [call, bill, tomorrowTask, { ...lastWeek, taskStatusId: 's1' }] });
    await renderSection(<TasksSection />);
    expect(await screen.findByText('Still to do from before')).toBeTruthy();
    expect(screen.getAllByText('Renew the car insurance')).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: 'Call Nani about Sunday: To do' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Pay the electricity bill: Done' })).toBeChecked();
    expect(screen.getAllByText('Send Zainab the reading list')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: /Every task, by day/ }));
    expect(mockPush).toHaveBeenCalledWith('/plan/tasks');
  });

  it('says what it is for when there is nothing, and opens the sheet when reached from Today', async () => {
    serve({ tasks: [] });
    const started = jest.fn();
    await renderSection(<TasksSection startLogging="task" onStarted={started} />);
    expect(await screen.findByText('Nothing to do yet')).toBeTruthy();
    expect(await screen.findByLabelText('Task')).toBeTruthy();
    expect(started).toHaveBeenCalled();
  });
});

describe('Tasks on other days', () => {
  it('shows what is coming up by day, and earlier ones', async () => {
    serve({ intentions: [gentle], tasks: [call, tomorrowTask, lastWeek] });
    await renderSection(<TasksScreen />);
    expect(await screen.findByText(`Tomorrow, ${longDay(shiftDay(t, 1))}`)).toBeTruthy();
    expect(screen.getByText('Send Zainab the reading list')).toBeTruthy();
    expect(screen.getByText('Be gentle at home · High')).toBeTruthy();
    // Today's are on Plan › Tasks
    expect(screen.queryByText('Call Nani about Sunday')).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Earlier' }));
    expect(await screen.findByText('Renew the car insurance')).toBeTruthy();
    expect(screen.queryByText('Send Zainab the reading list')).toBeNull();
  });

  it('keeps one intention’s tasks, today’s included', async () => {
    serve({ intentions: [gentle], tasks: [call, bill, tomorrowTask] });
    await renderSection(<TasksScreen intentionId="i1" />);
    expect(await screen.findByText('For “Be gentle at home”')).toBeTruthy();
    expect(await screen.findByText('Call Nani about Sunday')).toBeTruthy();
    expect(screen.getByText('Send Zainab the reading list')).toBeTruthy();
    expect(screen.queryByText('Pay the electricity bill')).toBeNull();
  });

  it('reads today’s tasks only for one intention’s tasks (review m4b 9)', async () => {
    serve({ intentions: [gentle], tasks: [call, tomorrowTask] });
    await renderSection(<TasksScreen />);
    expect(await screen.findByText('Send Zainab the reading list')).toBeTruthy();
    expect(jest.mocked(intentionsApi.tasks).mock.calls.some(([p]) => p.startDate === t && p.endDate === t)).toBe(false);
  });

  it('pages Coming up ahead by month: opens on the nearest month with tasks, “Show …” skips an empty one', async () => {
    const cur = monthOf(t);
    const [soon, gap, later] = [1, 2, 3].map((n) => shiftMonth(cur, n));
    const soonTask: Task = { ...tomorrowTask, id: 'soon', title: 'Book the hall for the walima', date: at(`${soon}-15`) };
    const laterTask: Task = { ...tomorrowTask, id: 'later', title: 'Renew the passport', date: at(`${later}-15`) };
    serve({ intentions: [gentle], tasks: [soonTask, laterTask] });
    await renderSection(<TasksScreen />);
    expect(await screen.findByText('Book the hall for the walima')).toBeTruthy();
    // Nothing left this month: it opens on the next month with tasks, and says so before any press
    expect(screen.getByText(`Showing ${monthName(cur)} and ${monthName(soon)}`)).toBeTruthy();
    expect(screen.queryByText('Renew the passport')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: `Show ${monthName(later)}` }));
    expect(await screen.findByText('Renew the passport')).toBeTruthy();
    expect(screen.getByText(`Showing ${monthName(cur)}, ${monthName(soon)}, ${monthName(gap)} and ${monthName(later)}`)).toBeTruthy();
  });

  it('says when nothing is planned ahead', async () => {
    serve({ tasks: [] });
    await renderSection(<TasksScreen />);
    expect(await screen.findByText('Nothing planned ahead')).toBeTruthy();
  });
});
