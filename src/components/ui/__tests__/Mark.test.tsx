import { AccessibilityInfo } from 'react-native';
import { render, screen, userEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { CheckRow } from '../CheckRow';
import { Mark, MarkButton } from '../Mark';
import { Text } from '../Text';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), mark: jest.fn(), selection: jest.fn() } }));

const part = () => screen.queryByTestId('mark-part', { includeHiddenElements: true });
const noop = () => undefined;

it('fills its ring by the amount done, and not at all before anything is', async () => {
  const { rerender } = await render(<Mark state="open" />);
  expect(part()).toBeNull();
  await rerender(<Mark state="open" progress={0.33} />);
  expect(part()).toBeOnTheScreen();
  // Done is the filled circle, not a full ring
  await rerender(<Mark state="done" progress={1} />);
  expect(part()).toBeNull();
});

it('changes state under reduced motion too', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const at = (state: 'open' | 'done') => (
    <ThemeProvider>
      <Mark state={state} />
    </ThemeProvider>
  );
  const { rerender } = await render(at('open'));
  await rerender(at('done'));
  expect(screen.getByTestId('mark-done', { includeHiddenElements: true })).toBeOnTheScreen();
  await rerender(at('open'));
  expect(screen.getByTestId('mark-open', { includeHiddenElements: true })).toBeOnTheScreen();
});

it('is a 48 target that says whether it is marked', async () => {
  const onPress = jest.fn();
  const { rerender } = await render(<MarkButton state="open" label="Buy dates: To do" onPress={onPress} />);
  const button = screen.getByRole('checkbox', { name: 'Buy dates: To do' });
  expect(button).toHaveStyle({ width: 48, height: 48 });
  expect(button).not.toBeChecked();
  await userEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(1);
  await rerender(<MarkButton state="done" label="Buy dates: Done" onPress={onPress} />);
  expect(screen.getByRole('checkbox', { name: 'Buy dates: Done' })).toBeChecked();
});

it('keeps the circle and the rest of the row apart', async () => {
  const onMark = jest.fn();
  const onPress = jest.fn();
  await render(
    <CheckRow state="open" markLabel="Buy dates: To do" onMark={onMark} onPress={onPress} pressLabel="Buy dates">
      <Text>Buy dates</Text>
    </CheckRow>
  );
  await userEvent.press(screen.getByRole('checkbox', { name: 'Buy dates: To do' }));
  expect(onMark).toHaveBeenCalledTimes(1);
  expect(onPress).not.toHaveBeenCalled();
  await userEvent.press(screen.getByRole('button', { name: 'Buy dates' }));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(onMark).toHaveBeenCalledTimes(1);
});

it('presses nothing on a row that isn’t ready', async () => {
  await render(
    <CheckRow state="upcoming" markLabel="Isha: Upcoming" onMark={noop} onPress={noop} pressLabel="Isha" disabled>
      <Text>Isha</Text>
    </CheckRow>
  );
  expect(screen.getByRole('checkbox', { name: 'Isha: Upcoming' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Isha' })).toBeDisabled();
});

describe('the small tiles that open round a circle', () => {
  const tiles = () => screen.queryByTestId('mark-tiles', { includeHiddenElements: true });

  it('come with a mark, a prayer made up as much as any, and not with one that was there already', async () => {
    const { rerender } = await render(<Mark state="done" />);
    expect(tiles()).toBeNull();
    await rerender(<Mark state="open" />);
    expect(tiles()).toBeNull();
    await rerender(<Mark state="done" />);
    expect(tiles()).toBeTruthy();
    await rerender(<Mark state="missed" sacred />);
    expect(tiles()).toBeNull();
    await rerender(<Mark state="later" sacred />);
    expect(tiles()).toBeTruthy();
  });

  it('stay away under reduced motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const at = (state: 'open' | 'done') => (
      <ThemeProvider>
        <Mark state={state} />
      </ThemeProvider>
    );
    const { rerender } = await render(at('open'));
    await rerender(at('done'));
    expect(tiles()).toBeNull();
  });
});
