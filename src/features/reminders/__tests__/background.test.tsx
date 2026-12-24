/** An iPhone started by an answer: the answer goes first, the screens after it, or at once when someone opens the app. */
import { act, render } from '@testing-library/react-native';
import { AppRegistry, AppState, Text } from 'react-native';

const mockNative = { takeTaps: jest.fn(async () => '[{}]'), addListener: jest.fn(), finished: jest.fn() };
let mockSent = () => {};
const mockSend = jest.fn(() => new Promise<void>((resolve) => (mockSent = resolve)));
jest.mock('../../../../modules/reminders', () => ({ native: mockNative }));
jest.mock('../send', () => ({ sendAnswers: () => mockSend() }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(async () => true) }));

let changed: ((state: string) => void) | undefined;
const start = (state: string) => {
  (AppState as { currentState: string }).currentState = state;
  let loaded!: typeof import('../background');
  jest.isolateModules(() => (loaded = jest.requireActual('../background')));
  return loaded.answerFirst;
};
const settledYet = async (promise: Promise<void>) => {
  let done = false;
  void promise.then(() => (done = true));
  await act(async () => {});
  return done;
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, heard: typeof changed) => {
    changed = heard;
    return { remove: () => (changed = undefined) };
  }) as never);
});
afterAll(() => ((AppState as { currentState: string }).currentState = 'active'));

it('holds nothing back in a normal start', () => {
  expect(start('active')).toBeNull();
  expect(mockSend).not.toHaveBeenCalled();
});

it('started by an answer, sends it before the screens are prepared, then tells iOS it is done', async () => {
  const first = start('background')!;
  expect(await settledYet(first)).toBe(false);
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockNative.finished).not.toHaveBeenCalled();
  mockSent();
  expect(await settledYet(first)).toBe(true);
  expect(mockNative.finished).toHaveBeenCalledTimes(1);
  expect(changed).toBeUndefined();
});

it('that cannot be sent yet (no key, no internet): the app follows all the same, and the phone is told', async () => {
  const warned = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  mockSend.mockImplementationOnce(() => Promise.reject(new Error('The key could not be read')));
  const first = start('background')!;
  expect(await settledYet(first)).toBe(true);
  expect(mockNative.finished).toHaveBeenCalledTimes(1);
  expect(warned).toHaveBeenCalled();
  warned.mockRestore();
});

it('opened while it is still sending, shows the app at once', async () => {
  const first = start('background')!;
  expect(await settledYet(first)).toBe(false);
  changed!('active');
  expect(await settledYet(first)).toBe(true);
});

it('draws nothing until then, and reads the screens only when it is their turn', async () => {
  const register = jest.spyOn(AppRegistry, 'registerComponent').mockImplementation(((name: string) => name) as never);
  const { registerAfter } = jest.requireActual<typeof import('../AnswerFirst')>('../AnswerFirst');
  let go = () => {};
  const App = () => <Text>The app</Text>;
  const load = jest.fn(() => App);
  registerAfter(new Promise((resolve) => (go = resolve)), load);
  expect(register).toHaveBeenCalledWith('main', expect.any(Function));
  const Root = (register.mock.calls[0]![1] as () => React.ComponentType)();
  const screen = await render(<Root />);
  expect(screen.queryByText('The app')).toBeNull();
  expect(load).not.toHaveBeenCalled();
  await act(async () => go());
  expect(screen.getByText('The app')).toBeTruthy();
});
