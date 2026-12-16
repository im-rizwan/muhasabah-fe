import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { colors, ThemeProvider } from '@/theme';
import { ReflectionField } from '../ReflectionField';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn() } }));

const prompt = 'Where did you feel close to Allah today?';

describe('ReflectionField', () => {
  it('labels the field with the prompt and keeps the privacy line visible', async () => {
    await render(<ReflectionField prompt={prompt} hint="A sentence is enough." />);
    expect(screen.getByText(prompt)).toBeOnTheScreen();
    expect(screen.getByText('A sentence is enough.')).toBeOnTheScreen();
    expect(screen.getByText('Only you can see this.')).toBeOnTheScreen();
    const input = screen.getByLabelText(prompt);
    expect(input).toHaveProp('multiline', true);
    expect(input).toHaveProp('accessibilityHint', 'A sentence is enough. Only you can see this.');
  });

  it('takes its own privacy note and an autosave status', async () => {
    await render(<ReflectionField prompt={prompt} privacyNote="Your guardian can see this." status="Saved just now" />);
    expect(screen.getByText('Your guardian can see this.')).toBeOnTheScreen();
    expect(screen.getByText('Saved just now')).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(screen.queryByText('Only you can see this.')).toBeNull();
  });

  it('starts empty, with a placeholder, and reports what is written', async () => {
    const onChangeText = jest.fn();
    await render(<ReflectionField prompt={prompt} placeholder="Write freely" onChangeText={onChangeText} />);
    const input = screen.getByPlaceholderText('Write freely');
    expect(input).toHaveDisplayValue('');
    await userEvent.type(input, 'Asr');
    expect(onChangeText).toHaveBeenLastCalledWith('Asr');
  });

  it('shows a default value', async () => {
    await render(<ReflectionField prompt={prompt} defaultValue="Standing for Asr." />);
    expect(screen.getByLabelText(prompt)).toHaveDisplayValue('Standing for Asr.');
  });

  it('draws the focus ring colour while focused', async () => {
    await render(
      <ThemeProvider override="dark">
        <ReflectionField prompt={prompt} />
      </ThemeProvider>
    );
    const input = screen.getByLabelText(prompt);
    expect(input).toHaveStyle({ borderColor: colors.dark.line });
    await fireEvent(input, 'focus');
    expect(screen.getByLabelText(prompt)).toHaveStyle({ borderColor: colors.dark.focusRing });
    await fireEvent(input, 'blur');
    expect(screen.getByLabelText(prompt)).toHaveStyle({ borderColor: colors.dark.line });
  });

  it('is not editable when disabled', async () => {
    await render(<ReflectionField prompt={prompt} disabled />);
    const input = screen.getByLabelText(prompt);
    expect(input).toHaveProp('editable', false);
    expect(input).toBeDisabled();
  });
});
