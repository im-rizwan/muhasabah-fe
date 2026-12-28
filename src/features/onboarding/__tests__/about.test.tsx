import { fireEvent, screen } from '@testing-library/react-native';
import type { User } from '@/api/types';
import About from '@/app/onboarding/about';
import { renderScreen, resetScreenState } from '@/features/today/test-utils';
import { useAuthStore } from '@/store/auth';
import { useOnboardingStore } from '@/store/onboarding';

jest.mock('expo-router', () => {
  const router = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
  return { router, useRouter: () => router };
});
const mockRouter = (jest.requireMock('expo-router') as { router: Record<string, jest.Mock> }).router;
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));

/** Just confirmed their email: no profile yet. */
const NEW_USER: User = {
  id: 'u1',
  email: 'aisha@example.com',
  isEmailVerified: true,
  displayName: null,
  age: null,
  city: null,
  country: null,
  isOnboarded: false,
  latitude: null,
  longitude: null,
  timezone: null,
  lastLoginAt: null,
  isActive: true,
  createdAt: '2026-12-16T09:00:00.000Z',
  updatedAt: '2026-12-16T09:00:00.000Z',
};
const AGE_ERROR = 'Enter an age between 18 and 120, or leave it blank.';

beforeEach(() => {
  useOnboardingStore.getState().reset();
  useAuthStore.setState({ user: NEW_USER, status: 'signedIn' });
});
afterEach(() => {
  resetScreenState();
  useAuthStore.setState({ status: 'signedOut' });
  for (const f of Object.values(mockRouter)) if (jest.isMockFunction(f)) f.mockClear();
});

async function fillAndContinue(age: string) {
  await fireEvent.changeText(screen.getByLabelText('What should we call you?'), 'Aisha');
  await fireEvent.changeText(screen.getByLabelText('Your age (optional)'), age);
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
}

describe('About you (screens 19–20): minimum age 18', () => {
  it('refuses 17 with the designed sentence, and stays on the step', async () => {
    await renderScreen(<About />);
    await fillAndContinue('17');
    expect(await screen.findByText(AGE_ERROR)).toBeTruthy();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(useOnboardingStore.getState().age).toBe('');
  });

  it('refuses 13, the old minimum', async () => {
    await renderScreen(<About />);
    await fillAndContinue('13');
    expect(await screen.findByText(AGE_ERROR)).toBeTruthy();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('takes 18 and goes on to Where you are', async () => {
    await renderScreen(<About />);
    await fillAndContinue('18');
    expect(screen.queryByText(AGE_ERROR)).toBeNull();
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/where');
    expect(useOnboardingStore.getState()).toMatchObject({ displayName: 'Aisha', age: '18' });
  });

  it('age stays optional: an empty age goes on too', async () => {
    await renderScreen(<About />);
    await fillAndContinue('');
    expect(screen.queryByText(AGE_ERROR)).toBeNull();
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/where');
    expect(useOnboardingStore.getState().age).toBe('');
  });

  it('asks male or female once, and goes on without it', async () => {
    await renderScreen(<About />);
    await fireEvent.press(screen.getByLabelText('Female'));
    await fillAndContinue('');
    expect(useOnboardingStore.getState().sex).toBe('FEMALE');
    // Pressed again, it's taken back
    await fireEvent.press(screen.getByLabelText('Female'));
    await fillAndContinue('');
    expect(useOnboardingStore.getState().sex).toBeNull();
    expect(mockRouter.push).toHaveBeenCalledTimes(2);
  });
});
