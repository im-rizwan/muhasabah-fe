import { act, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useIconShortcuts } from '../useIconShortcuts';

let mockWaiting: string | null = null;
let mockPressed: (() => void) | null = null;
jest.mock('../../../../modules/shortcuts', () => ({
  native: {
    take: async () => {
      const id = mockWaiting;
      mockWaiting = null;
      return id;
    },
    addListener: (_: string, f: () => void) => {
      mockPressed = f;
      return { remove: () => (mockPressed = null) };
    },
  },
}));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));

const went = router.navigate as jest.Mock;
function Host() {
  useIconShortcuts();
  return null;
}
beforeEach(() => went.mockClear());

it('goes where the press that started the app asked for, and later ones too', async () => {
  mockWaiting = 'qibla';
  const shown = await render(<Host />);
  await act(async () => undefined);
  expect(went.mock.calls).toEqual([['/open/qibla']]);
  mockWaiting = 'dhikr';
  await act(async () => mockPressed!());
  expect(went).toHaveBeenLastCalledWith({ pathname: '/open/[place]', params: { place: 'dhikr' } });
  await act(async () => shown.unmount());
  expect(mockPressed).toBeNull();
});

it('stays put with nothing pressed, or something it doesn’t know', async () => {
  await render(<Host />);
  await act(async () => undefined);
  mockWaiting = 'settings';
  await act(async () => mockPressed!());
  expect(went).not.toHaveBeenCalled();
});
