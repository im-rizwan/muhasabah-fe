import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { growthApi } from '@/api/growth';
import { useToastStore } from '@/components/ui/Toast';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { HealthSection } from '../health/ui/HealthSection';
import { SkillDetailScreen } from '../study/ui/SkillDetailScreen';
import { SkillsSection } from '../study/ui/SkillsSection';
import { StudySection } from '../study/ui/StudySection';
import { clearCache, page, renderSection } from '../__testutils__/render';
import { LOAD_ERROR_COPY } from '@/features/shared/LoadError';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true, setParams: jest.fn() },
}));

// LoadError's words for no connection (the subject is each section's own)
const OFFLINE_TITLE = LOAD_ERROR_COPY.offline;

/** Past the skeleton's 400 ms: a paused query must never leave a section on it. */
async function waitPastSkeleton() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 500));
  });
}

beforeEach(() => {
  // Every read would succeed: nothing is sent while offline, so none is made
  jest.spyOn(growthApi, 'studyLogs').mockResolvedValue(page([]));
  jest.spyOn(growthApi, 'studySubjects').mockResolvedValue([{ id: 's1', name: 'Tafsir', isDefault: true }]);
  jest.spyOn(growthApi, 'studyModes').mockResolvedValue([{ id: 'm1', name: 'Book', isDefault: true }]);
  jest.spyOn(growthApi, 'skills').mockResolvedValue([{ id: 'k1', name: 'Arabic language', usageCount: 0 }]);
  jest.spyOn(growthApi, 'skillLogs').mockResolvedValue(page([]));
  jest.spyOn(growthApi, 'topics').mockResolvedValue([]);
  jest.spyOn(growthApi, 'sleepLogs').mockResolvedValue(page([]));
  jest.spyOn(growthApi, 'fitnessLogs').mockResolvedValue(page([]));
  jest.spyOn(growthApi, 'nutritionLogs').mockResolvedValue(page([]));
  jest.spyOn(growthApi, 'fitrahLogs').mockResolvedValue(page([]));
  jest.spyOn(growthApi, 'fitnessActivities').mockResolvedValue([]);
  jest.spyOn(growthApi, 'nutritionFoods').mockResolvedValue([]);
  jest.spyOn(growthApi, 'fitrahPractices').mockResolvedValue([]);
  jest.spyOn(growthApi, 'fitnessIntensities').mockResolvedValue([]);
  // A cold start with no connection: queries pause before their first fetch
  markUnreachable();
});
afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  useToastStore.setState({ current: null });
  jest.restoreAllMocks();
});

describe('offline on a cold start (B1)', () => {
  it('Health says it couldn’t reach Muhasabah, keeps the four tiles, and logs sleep on the device', async () => {
    await renderSection(<HealthSection />);
    expect(await screen.findByText(OFFLINE_TITLE)).toBeTruthy();
    await waitPastSkeleton();
    expect(screen.getByText(OFFLINE_TITLE)).toBeTruthy();
    expect(growthApi.sleepLogs).not.toHaveBeenCalled();
    for (const name of ['Sleep', 'Move', 'Food', 'Fitrah']) expect(screen.getByRole('button', { name })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Sleep' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/sleep' });
    expect(useToastStore.getState().current?.message).toBe('Sleep logged · saved on this device, will sync');
  });

  it('Health loads once the connection returns', async () => {
    await renderSection(<HealthSection />);
    expect(await screen.findByText(OFFLINE_TITLE)).toBeTruthy();
    await act(async () => markReachable());
    expect(await screen.findByText('Nothing logged yet')).toBeTruthy();
    expect(screen.queryByText(OFFLINE_TITLE)).toBeNull();
  });

  it('Study says so and keeps Log study, which logs with a subject and a way added from the sheet', async () => {
    await renderSection(<StudySection />);
    expect(await screen.findByText(OFFLINE_TITLE)).toBeTruthy();
    await waitPastSkeleton();
    await fireEvent.press(screen.getByRole('button', { name: 'Log study' }));
    expect(screen.getByText('What you studied')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await fireEvent.press(screen.getAllByRole('togglebutton', { name: 'Add' })[0]!);
    await fireEvent.changeText(await screen.findByLabelText('Name'), 'Seerah');
    await fireEvent.press(screen.getByRole('button', { name: 'Add subject' }));
    // Chosen, though the list it joins isn't on the device
    expect((await screen.findByRole('togglebutton', { name: 'Seerah' })).props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getAllByRole('togglebutton', { name: 'Add' })[1]!);
    await fireEvent.changeText(await screen.findByLabelText('Name'), 'Podcast');
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect((await screen.findByRole('togglebutton', { name: 'Podcast' })).props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const [subject, mode, log] = outbox.entries;
    expect(log).toMatchObject({ method: 'POST', path: '/tracking/islamic-study', body: { subjectId: subject!.clientId, studyModeId: mode!.clientId } });
    expect(useToastStore.getState().current?.message).toBe('Study logged · saved on this device, will sync');
  });

  it('Skills says so and keeps Add a skill', async () => {
    await renderSection(<SkillsSection />);
    expect(await screen.findByText(OFFLINE_TITLE)).toBeTruthy();
    await waitPastSkeleton();
    expect(screen.getByRole('button', { name: 'Add a skill' })).toBeTruthy();
  });

  it('the skill detail says so instead of a skeleton', async () => {
    await renderSection(<SkillDetailScreen id="k1" />);
    expect(await screen.findByText(OFFLINE_TITLE)).toBeTruthy();
    await waitPastSkeleton();
    expect(screen.getByText(OFFLINE_TITLE)).toBeTruthy();
  });
});
