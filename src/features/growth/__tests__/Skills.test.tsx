import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { growthApi, type Skill, type SkillProgressLog, type SkillTopic } from '@/api/growth';
import { useToastStore } from '@/components/ui/Toast';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { today } from '@/features/shared/dates';
import { SkillDetailScreen } from '../study/ui/SkillDetailScreen';
import { SkillsSection } from '../study/ui/SkillsSection';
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
const arabic: Skill = { id: 'k1', name: 'Arabic language', usageCount: 2 };
const speaking: Skill = { id: 'k2', name: 'Public speaking', usageCount: 0 };
const topics: SkillTopic[] = [
  { id: 't1', skillId: 'k1', name: 'Nahw (grammar)', isPending: false, usageCount: 1 },
  { id: 't2', skillId: 'k1', name: 'Reading without vowels', isPending: true, usageCount: 0 },
];
const entries: SkillProgressLog[] = [
  { id: 'e1', skillId: 'k1', skillTopicId: 't1', progress: 50, date: at('2026-12-12') },
  { id: 'e0', skillId: 'k1', skillTopicId: null, progress: 0, date: at('2026-10-01') },
];

function serve(skills: Skill[], logs: SkillProgressLog[] = []) {
  jest.spyOn(growthApi, 'skills').mockResolvedValue(skills);
  jest.spyOn(growthApi, 'skillLogs').mockResolvedValue(page(logs));
  jest.spyOn(growthApi, 'topics').mockImplementation(async (id: string) => topics.filter((x) => x.skillId === id));
}

afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  mockPush.mockReset();
  useToastStore.setState({ current: null });
  jest.restoreAllMocks();
});

describe('Growth › Skills', () => {
  it('shows the empty state and adds a skill with its topic and where it is now', async () => {
    serve([]);
    await renderSection(<SkillsSection />);
    expect(await screen.findByText('What are you working on?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add a skill' }));
    await fireEvent.changeText(screen.getByLabelText('Skill'), 'Calligraphy');
    await fireEvent.changeText(screen.getByLabelText('Topic'), 'Naskh script');
    await fireEvent.press(screen.getByRole('radio', { name: /Finding my feet/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add skill' }));
    const [skill, topic, entry] = outbox.entries;
    expect(skill).toMatchObject({ method: 'POST', path: '/customization/skills', body: { name: 'Calligraphy' } });
    expect(topic).toMatchObject({ method: 'POST', path: `/customization/skills/${skill!.clientId}/topics`, body: { name: 'Naskh script' } });
    expect(entry).toMatchObject({ method: 'POST', path: '/tracking/skills', body: { skillId: skill!.clientId, progress: 25, date: t } });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Calligraphy added' });
    expect(await screen.findByText('Finding my feet · 0 of 1 topic covered')).toBeTruthy();
  });

  it('refuses a name already on the list', async () => {
    serve([arabic]);
    await renderSection(<SkillsSection />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add a skill' }));
    await fireEvent.changeText(screen.getByLabelText('Skill'), 'arabic language');
    await fireEvent.press(screen.getByRole('button', { name: 'Add skill' }));
    expect(screen.getByText('You already have a skill with this name')).toBeTruthy();
    expect(outbox.entries).toHaveLength(0);
  });

  it('lists each skill with its latest word and topics, and opens it', async () => {
    serve([arabic, speaking], entries);
    await renderSection(<SkillsSection />);
    expect(await screen.findByText('Skills you’re building')).toBeTruthy();
    expect(await screen.findByText('Comfortable · 1 of 2 topics covered')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /Arabic language/ }));
    expect(mockPush).toHaveBeenCalledWith('/growth/skill/k1');
  });
});

describe('A skill', () => {
  it('shows topics and how it’s gone, and says how it’s going', async () => {
    serve([arabic, speaking], entries);
    await renderSection(<SkillDetailScreen id="k1" />);
    expect(await screen.findByText('Arabic language')).toBeTruthy();
    expect(screen.getByText('You said it’s going comfortably, on Saturday 12 December.')).toBeTruthy();
    expect(await screen.findByText('Reading without vowels')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Comfortable, Nahw \(grammar\), Saturday 12 December/ })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Say how it’s going' }));
    expect(screen.getByText('How’s Arabic language going?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: /Confident/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/skills', body: { skillId: 'k1', progress: 75, date: t } });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Arabic language logged', action: 'Undo' });
  });

  it('keeps Save enabled with a note too long, but sends nothing (GR-Study-note-error)', async () => {
    const nativeFocus = jest.requireActual('@react-native/jest-preset/jest/MockNativeMethods').default.focus as jest.Mock;
    serve([arabic], entries);
    await renderSection(<SkillDetailScreen id="k1" />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Say how it’s going' }));
    await fireEvent.changeText(screen.getByLabelText('Note'), 'x'.repeat(501));
    expect(screen.getByRole('button', { name: 'Save' })).not.toBeDisabled();
    nativeFocus.mockClear();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(outbox.pendingCount).toBe(0);
    expect(nativeFocus).toHaveBeenCalled();
  });

  it('edits and clears an entry', async () => {
    serve([arabic], entries);
    await renderSection(<SkillDetailScreen id="k1" />);
    await fireEvent.press(await screen.findByRole('button', { name: /^Comfortable/ }));
    expect(screen.getAllByText('Saturday 12 December').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear this entry' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'DELETE', path: '/tracking/skills/e1' });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Entry cleared', action: 'Undo' });
  });

  it('ticks a topic off with its circle, in place, with Undo', async () => {
    serve([arabic], entries);
    await renderSection(<SkillDetailScreen id="k1" />);
    const names = () => screen.getAllByRole('checkbox').map((c) => c.props.accessibilityLabel);
    await screen.findByRole('checkbox', { name: 'Reading without vowels: To learn' });
    const before = names().length;
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Reading without vowels: To learn' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'PATCH', path: '/customization/skills/k1/topics/t2', body: { isPending: false } });
    expect(await screen.findByRole('checkbox', { name: 'Reading without vowels: Covered' })).toBeTruthy();
    expect(names()).toHaveLength(before);
    expect(useToastStore.getState().current).toMatchObject({ message: 'Reading without vowels covered', action: 'Undo' });
    await act(async () => useToastStore.getState().current!.onAction!());
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PATCH', body: { isPending: true } });
  });

  it('marks a topic covered in its details, and removes one no entry uses', async () => {
    serve([arabic], entries);
    await renderSection(<SkillDetailScreen id="k1" />);
    await fireEvent.press(await screen.findByRole('button', { name: /Reading without vowels/ }));
    expect(screen.getByText('Not in any entry yet, so it can be removed.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Covered' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'PATCH', path: '/customization/skills/k1/topics/t2', body: { name: 'Reading without vowels', isPending: false } });
    await fireEvent.press(await screen.findByRole('button', { name: /Reading without vowels/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove topic' }));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'DELETE', path: '/customization/skills/k1/topics/t2' });
  });

  it('says calmly that a skill with entries can’t be removed, and still renames it', async () => {
    serve([arabic, speaking], entries);
    await renderSection(<SkillDetailScreen id="k1" />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Rename or remove' }));
    expect(screen.getByText('Arabic language can’t be removed yet')).toBeTruthy();
    expect(screen.getByText('It has 2 entries in How it’s gone. Archive it to take it off your skills and keep those entries, or keep it here as a record.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove skill' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Archive skill' })).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'public Speaking');
    await fireEvent.press(screen.getByRole('button', { name: 'Save name' }));
    expect(screen.getByText('You already have a skill with this name')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Arabic');
    await fireEvent.press(screen.getByRole('button', { name: 'Save name' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/customization/skills/k1', body: { name: 'Arabic' } });
  });

  it('Undo of removing a covered topic brings it back covered (should-fix 3)', async () => {
    const covered: SkillTopic = { id: 't3', skillId: 'k2', name: 'Pacing', isPending: false, usageCount: 0 };
    serve([speaking], []);
    jest.spyOn(growthApi, 'topics').mockResolvedValue([covered]);
    await renderSection(<SkillDetailScreen id="k2" />);
    await fireEvent.press(await screen.findByRole('button', { name: /Pacing/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove topic' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'DELETE', path: '/customization/skills/k2/topics/t3' });
    await act(async () => useToastStore.getState().current!.onAction!());
    const [, create, patch] = outbox.entries;
    expect(create).toMatchObject({ method: 'POST', path: '/customization/skills/k2/topics', body: { name: 'Pacing' } });
    // The POST takes only the name (the server makes it To learn), so Covered follows as a PATCH
    expect(patch).toMatchObject({ method: 'PATCH', path: `/customization/skills/k2/topics/${create!.clientId}`, body: { isPending: false } });
    expect(await screen.findByRole('checkbox', { name: 'Pacing: Covered' })).toBeTruthy();
  });

  it('Undo of removing a skill brings its covered topics back covered (should-fix 3)', async () => {
    const covered: SkillTopic = { id: 't3', skillId: 'k2', name: 'Pacing', isPending: false, usageCount: 0 };
    const toLearn: SkillTopic = { id: 't4', skillId: 'k2', name: 'Openings', isPending: true, usageCount: 0 };
    serve([speaking], []);
    jest.spyOn(growthApi, 'topics').mockResolvedValue([covered, toLearn]);
    await renderSection(<SkillDetailScreen id="k2" />);
    expect(await screen.findByText('Pacing')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Rename or remove' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove skill' }));
    await act(async () => useToastStore.getState().current!.onAction!());
    const [, skill, ...rest] = outbox.entries;
    expect(skill).toMatchObject({ method: 'POST', path: '/customization/skills', body: { name: 'Public speaking' } });
    const topicsPath = `/customization/skills/${skill!.clientId}/topics`;
    expect(rest.map((e) => [e.method, e.path, e.body])).toEqual([
      ['POST', topicsPath, { name: 'Pacing' }],
      ['PATCH', `${topicsPath}/${rest[0]!.clientId}`, { isPending: false }],
      ['POST', topicsPath, { name: 'Openings' }],
    ]);
  });

  it('archives a skill with entries, with Undo (PLAN: archive, not delete)', async () => {
    serve([arabic, speaking], entries);
    await renderSection(<SkillDetailScreen id="k1" />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Rename or remove' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Archive skill' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/customization/skills/k1/archive' });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Arabic language archived', action: 'Undo' });
    await act(async () => useToastStore.getState().current!.onAction!());
    expect(outbox.entries[1]).toMatchObject({ method: 'POST', path: '/customization/skills/k1/unarchive' });
  });

  it('offline, archiving a skill or a topic keeps its Undo (PROPOSED)', async () => {
    serve([arabic, speaking], entries);
    await renderSection(<SkillDetailScreen id="k1" />);
    markUnreachable();
    await fireEvent.press(await screen.findByRole('button', { name: /^Nahw \(grammar\)/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Archive topic' }));
    expect(useToastStore.getState().current).toMatchObject({ message: 'Nahw (grammar) archived · saved on this device, will sync', action: 'Undo' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Rename or remove' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Archive skill' }));
    expect(useToastStore.getState().current).toMatchObject({ message: 'Arabic language archived · saved on this device, will sync', action: 'Undo' });
  });

  it('archived skills leave the list', async () => {
    serve([{ ...arabic, archivedAt: '2026-12-15T10:00:00.000Z' }, speaking], entries);
    await renderSection(<SkillsSection />);
    expect(await screen.findByText('Public speaking')).toBeTruthy();
    expect(screen.queryByText('Arabic language')).toBeNull();
  });

  it('archives a topic with entries: it leaves the topics and the picker, and its entries keep its name', async () => {
    serve([arabic], entries);
    await renderSection(<SkillDetailScreen id="k1" />);
    await fireEvent.press(await screen.findByRole('button', { name: /^Nahw \(grammar\)/ }));
    expect(screen.getByText('In 1 entry, so it stays as a record. You can rename it, or archive it to take it off this skill.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove topic' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Archive topic' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/customization/skills/k1/topics/t1/archive' });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Nahw (grammar) archived', action: 'Undo' });
    // Gone from the topics; the entry that uses it still names it
    expect(screen.queryByRole('button', { name: /^Nahw \(grammar\)/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^\w[^,]*, Nahw \(grammar\), / })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Say how it’s going' }));
    await fireEvent.press(screen.getByRole('combobox', { name: 'Topic, if it’s about one' }));
    expect(await screen.findByRole('radio', { name: 'Reading without vowels' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Nahw (grammar)' })).toBeNull();
  });

  it('removes a skill with no entries, with Undo', async () => {
    serve([speaking], []);
    await renderSection(<SkillDetailScreen id="k2" />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Rename or remove' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove skill' }));
    expect(outbox.entries[0]).toMatchObject({ method: 'DELETE', path: '/customization/skills/k2' });
    expect(useToastStore.getState().current).toMatchObject({ message: 'Public speaking removed', action: 'Undo' });
  });
});
