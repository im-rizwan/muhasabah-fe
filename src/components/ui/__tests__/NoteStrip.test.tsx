import { act, render, screen, userEvent } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { ThemeProvider } from '@/theme';
import { NoteStrip, type StripNote } from '../NoteStrip';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn() } }));

const NOTE: StripNote = { id: 'times', icon: 'clock', title: 'One time to go', words: 'Today shows them once all five are in.', action: 'Prayer times' };
const drawn = (note: StripNote | null, onClose: (id: string) => void = () => undefined) => (
  <ThemeProvider>
    <NoteStrip note={note} onClose={onClose} gap={24} />
  </ThemeProvider>
);

it('a press anywhere on it does what it says, and the cross closes it, each its own button', async () => {
  const onAction = jest.fn();
  const onClose = jest.fn();
  await render(drawn({ ...NOTE, onAction }, onClose));
  await userEvent.press(screen.getByRole('button', { name: 'One time to go. Today shows them once all five are in. Prayer times' }));
  expect([onAction.mock.calls.length, onClose.mock.calls.length]).toEqual([1, 0]);
  const cross = screen.getByRole('button', { name: 'Close “One time to go”' });
  expect(StyleSheet.flatten(cross.props.style)).toMatchObject({ width: 48, height: 48 });
  await userEvent.press(cross);
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledWith('times');
});

it('one without anything to do is only read', async () => {
  await render(drawn({ ...NOTE, action: undefined }));
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.getByLabelText('One time to go. Today shows them once all five are in.')).toBeTruthy();
});

it('closed, it is gone for a screen reader at once, and from the page when it has closed up', async () => {
  jest.useFakeTimers();
  const view = await render(drawn(NOTE));
  await view.rerender(drawn(null));
  expect(screen.queryByTestId('note-strip')).toBeNull();
  expect(screen.queryByText('One time to go')).toBeNull();
  await act(async () => jest.advanceTimersByTime(400));
  expect(screen.queryByText('One time to go', { includeHiddenElements: true })).toBeNull();
  // The next one is there whole
  await view.rerender(drawn({ ...NOTE, id: 'friday', title: 'It’s Jumu’ah' }));
  expect(screen.getByText('It’s Jumu’ah')).toBeTruthy();
  jest.useRealTimers();
});
