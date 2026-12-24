/** The key is held once read, so every question gets a fresh start of the app. */
const started = (os: string, state: string) => {
  let answer = false;
  jest.isolateModules(() => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { AppState, Platform } = require('react-native') as typeof import('react-native');
    Platform.OS = os as typeof Platform.OS;
    Object.defineProperty(AppState, 'currentState', { value: state, configurable: true });
    answer = (require('../unlocked') as typeof import('../unlocked')).phoneUnlocked();
  });
  return answer;
};

const mockGet = jest.fn<string | null, []>();
const mockSet = jest.fn();
jest.mock('expo-secure-store', () => ({ AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1, getItem: () => mockGet(), setItem: () => mockSet() }));

const closed = () => {
  throw new Error('User interaction is not allowed');
};

describe('started by an answer on a reminder', () => {
  it('waits on an iPhone that nobody has unlocked since its restart, and makes no new key', () => {
    mockGet.mockImplementation(closed);
    expect(started('ios', 'background')).toBe(false);
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('runs once the Keychain can be read, on screen, and on Android', () => {
    mockGet.mockReturnValue('ab'.repeat(32));
    expect(started('ios', 'background')).toBe(true);
    mockGet.mockImplementation(closed);
    expect(started('ios', 'active')).toBe(true);
    expect(started('android', 'background')).toBe(true);
  });
});
