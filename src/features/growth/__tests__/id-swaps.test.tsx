import 'react-native-gesture-handler/jestSetup';
import type { AxiosRequestConfig } from 'axios';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { rhythmApi } from '@/api/rhythm';
import { __serverAnswersForTests, http } from '@/api/client';
import { growthApi } from '@/api/growth';
import { intentionsApi, type Intention } from '@/api/intentions';
import { useToastStore } from '@/components/ui/Toast';
import { outbox, setSyncOwnerResolver } from '@/sync';
import { markReachable } from '@/sync/connection';
import { HealthSection } from '../health/ui/HealthSection';
import { IntentionsSection } from '../intentions/ui/IntentionsSection';
import { createSkill } from '../study/mutations';
import { SkillDetailScreen } from '../study/ui/SkillDetailScreen';
import { StudySection } from '../study/ui/StudySection';
import { clearCache, page, renderSection } from '../__testutils__/render';

__serverAnswersForTests();

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
const mockSetParams = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true, setParams: (...a: unknown[]) => mockSetParams(...a) },
}));

/** What the outbox sends, answered by a fake server: a create gets `srv-<n>` as its id. */
let sent: AxiosRequestConfig[] = [];
function serveWrites() {
  let n = 0;
  jest.spyOn(http, 'request').mockImplementation((async (config: AxiosRequestConfig) => {
    sent.push(config);
    const body = (config.data ?? {}) as Record<string, unknown>;
    return { data: { success: true, data: config.method === 'POST' ? { ...body, id: `srv-${++n}` } : {} } };
  }) as never);
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  });
}

beforeEach(() => {
  sent = [];
  serveWrites();
  // The signed-in person owns the queue (importing the Intentions section loads the auth store, which asks)
  setSyncOwnerResolver(() => 'user-1');
  outbox.attach('user-1');
});
afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  mockSetParams.mockReset();
  useToastStore.setState({ current: null });
  jest.restoreAllMocks();
});

describe('an item just added keeps its place in the open form once it syncs (should-fix 1)', () => {
  beforeEach(() => {
    jest.spyOn(growthApi, 'sleepLogs').mockResolvedValue(page([]));
    jest.spyOn(growthApi, 'fitnessLogs').mockResolvedValue(page([]));
    jest.spyOn(growthApi, 'nutritionLogs').mockResolvedValue(page([]));
    jest.spyOn(growthApi, 'fitrahLogs').mockResolvedValue(page([]));
    jest.spyOn(growthApi, 'fitnessActivities').mockResolvedValue([]);
    jest.spyOn(growthApi, 'nutritionFoods').mockResolvedValue([]);
    jest.spyOn(growthApi, 'fitnessIntensities').mockResolvedValue([]);
  });

  it('Fitrah: a practice added with + shows once, chosen, and the log sends its server id once', async () => {
    let practices = [{ id: 'p1', name: 'Miswak', isDefault: true }];
    jest.spyOn(growthApi, 'fitrahPractices').mockImplementation(async () => practices);
    await renderSection(<HealthSection />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Fitrah' }));
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'Add' }));
    await fireEvent.changeText(await screen.findByLabelText('Name'), 'Kohl');
    // The server will list it once it has it
    practices = [...practices, { id: 'srv-1', name: 'Kohl', isDefault: false }];
    await fireEvent.press(screen.getByRole('button', { name: 'Add practice' }));
    await settle();
    expect(sent[0]).toMatchObject({ method: 'POST', url: '/customization/fitrah-practices' });

    const kohl = await screen.findAllByRole('togglebutton', { name: 'Kohl' });
    expect(kohl).toHaveLength(1);
    expect(kohl[0]!.props.accessibilityState).toMatchObject({ checked: true });

    // One practice: the button counts it once
    await fireEvent.press(screen.getByRole('button', { name: 'Save 1 practice' }));
    await settle();
    expect(sent.at(-1)).toMatchObject({ method: 'POST', url: '/tracking/fitrah-practices', data: { practices: ['srv-1'] } });
  });

  it('Study: a subject added with + stays chosen under its server id', async () => {
    let subjects = [{ id: 's1', name: 'Tafsir', isDefault: true }];
    jest.spyOn(growthApi, 'studyLogs').mockResolvedValue(page([]));
    jest.spyOn(growthApi, 'studySubjects').mockImplementation(async () => subjects);
    jest.spyOn(growthApi, 'studyModes').mockResolvedValue([{ id: 'm1', name: 'Book', isDefault: true }]);
    await renderSection(<StudySection />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Log study' }));
    await fireEvent.press(screen.getAllByRole('togglebutton', { name: 'Add' })[0]!);
    await fireEvent.changeText(await screen.findByLabelText('Name'), 'Aqeedah');
    subjects = [...subjects, { id: 'srv-1', name: 'Aqeedah', isDefault: false }];
    await fireEvent.press(screen.getByRole('button', { name: 'Add subject' }));
    await settle();

    const chips = await screen.findAllByRole('togglebutton', { name: 'Aqeedah' });
    expect(chips).toHaveLength(1);
    expect(chips[0]!.props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await settle();
    expect(sent.at(-1)).toMatchObject({ method: 'POST', url: '/tracking/islamic-study', data: { subjectId: 'srv-1', studyModeId: 'm1' } });
  });
});

describe('an intention written from the Hold sheet (review m4b B1)', () => {
  beforeEach(() => void jest.spyOn(rhythmApi, 'firstDay').mockResolvedValue({ date: null }));
  it('stays chosen under its server id once its create is sent, and the hold sends that id', async () => {
    let list: Intention[] = [{ id: 'i1', name: 'Be gentle at home', archivedAt: null, usageCount: 0 }];
    jest.spyOn(intentionsApi, 'intentions').mockImplementation(async () => list);
    jest.spyOn(intentionsApi, 'holds').mockResolvedValue(page([]));
    jest.spyOn(intentionsApi, 'tasks').mockResolvedValue(page([]));
    jest.spyOn(intentionsApi, 'taskStatuses').mockResolvedValue([]);
    jest.spyOn(intentionsApi, 'taskPriorities').mockResolvedValue([]);
    await renderSection(<IntentionsSection />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Hold an intention' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Write a new one' }));
    await fireEvent.changeText(await screen.findByLabelText('Your intention'), 'Smile more');
    // The server will list it once it has it
    list = [...list, { id: 'srv-1', name: 'Smile more', archivedAt: null, usageCount: 0 }];
    await fireEvent.press(screen.getByRole('button', { name: 'Save intention' }));
    await settle();
    await waitFor(() => expect(sent[0]).toMatchObject({ method: 'POST', url: '/customization/intentions', data: { name: 'Smile more' } }));
    await settle();

    const smile = await screen.findAllByRole('radio', { name: /Smile more/ });
    expect(smile).toHaveLength(1);
    expect(smile[0]!.props.accessibilityState).toMatchObject({ checked: true });

    await fireEvent.press(screen.getByRole('button', { name: 'Hold this intention' }));
    await settle();
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ method: 'POST', url: '/tracking/intentions', data: { intentionId: 'srv-1' } }));
  });
});

describe('opening a skill just added (should-fix 2)', () => {
  it('finds it by its server id when the create landed before the screen opened', async () => {
    const { clientId } = outbox.enqueue(createSkill, { name: 'Calligraphy' });
    await settle();
    expect(outbox.serverIdOf(clientId)).toBe('srv-1');
    jest.spyOn(growthApi, 'skills').mockResolvedValue([{ id: 'srv-1', name: 'Calligraphy', usageCount: 0 }]);
    jest.spyOn(growthApi, 'skillLogs').mockResolvedValue(page([]));
    jest.spyOn(growthApi, 'topics').mockResolvedValue([]);

    await renderSection(<SkillDetailScreen id={clientId} />);
    expect(await screen.findByText('Calligraphy')).toBeTruthy();
    expect(screen.queryByText('This skill isn’t here any more')).toBeNull();
    await waitFor(() => expect(mockSetParams).toHaveBeenCalledWith({ id: 'srv-1' }));
  });
});
