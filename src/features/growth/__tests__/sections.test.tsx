import 'react-native-gesture-handler/jestSetup';
import { fireEvent, screen } from '@testing-library/react-native';
import { PlanScreen } from '@/features/plan/PlanScreen';
import { PLAN_SECTIONS, planSection } from '@/features/plan/sections';
import { GrowthScreen } from '../GrowthScreen';
import { GROWTH_SECTIONS, growthSection } from '../sections';
import { renderSection } from '../__testutils__/render';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), setParams: jest.fn() }, useRouter: () => ({ push: jest.fn() }) }));

describe('Plan sections', () => {
  it('lists the four parts in tab order', () => {
    expect(PLAN_SECTIONS.map((s) => s.label)).toEqual(['Routine', 'Tasks', 'Goals', 'Intentions']);
  });

  it('opens the part named by ?section=, and Routine for anything else', () => {
    expect(planSection('goals').id).toBe('goals');
    expect(planSection('health').id).toBe('routine');
    expect(planSection(undefined).id).toBe('routine');
  });

  it('shows the title and the section tabs, and reports a change of part', async () => {
    const onChange = jest.fn();
    await renderSection(<PlanScreen section="routine" onSectionChange={onChange} />);
    expect(screen.getByRole('header', { name: 'Plan' })).toBeTruthy();
    fireEvent.press(screen.getByRole('tab', { name: 'Tasks' }));
    expect(onChange).toHaveBeenCalledWith('tasks');
  });
});

describe('Growth sections', () => {
  it('lists the parts in tab order', () => {
    expect(GROWTH_SECTIONS.map((s) => s.label)).toEqual(['Study', 'Skills', 'Health', 'My lists']);
  });

  it('opens the part named by ?section=, and Study for anything else', () => {
    expect(growthSection('health').id).toBe('health');
    expect(growthSection('skills').id).toBe('skills');
    expect(growthSection('nope').id).toBe('study');
    expect(growthSection(undefined).id).toBe('study');
  });

  it('shows the title and the section tabs, and reports a change of part', async () => {
    const onChange = jest.fn();
    await renderSection(<GrowthScreen section="study" onSectionChange={onChange} />);
    expect(screen.getByRole('header', { name: 'Growth' })).toBeTruthy();
    fireEvent.press(screen.getByRole('tab', { name: 'Health' }));
    expect(onChange).toHaveBeenCalledWith('health');
  });
});
