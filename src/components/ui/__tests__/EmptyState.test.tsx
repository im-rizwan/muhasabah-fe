import { render, screen, userEvent } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Button } from '../Button';
import { EmptyState } from '../EmptyState';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn() } }));

describe('EmptyState', () => {
  it('shows the title as a header and the body text', async () => {
    await render(
      <EmptyState icon="salah" title="Your prayer times aren’t set up yet">
        It takes a minute.
      </EmptyState>
    );
    expect(screen.getByRole('header', { name: 'Your prayer times aren’t set up yet' })).toBeOnTheScreen();
    expect(screen.getByText('It takes a minute.')).toBeOnTheScreen();
  });

  it('works with a title alone (no body, no action)', async () => {
    await render(<EmptyState title="Nothing logged yet" />);
    expect(screen.getByRole('header', { name: 'Nothing logged yet' })).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders a node body and one first step', async () => {
    const onPress = jest.fn();
    await render(
      <EmptyState
        title="Start with an intention"
        action={
          <Button variant="primary" onPress={onPress}>
            Set an intention
          </Button>
        }
      >
        <Text>Custom body</Text>
      </EmptyState>
    );
    expect(screen.getByText('Custom body')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Set an intention' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('keeps its icon decorative', async () => {
    await render(<EmptyState title="Nothing to look back on yet" icon="rhythm" />);
    expect(screen.queryByRole('image')).toBeNull();
  });

  it('renders text with numbers and nested text in it without crashing', async () => {
    const n = 3;
    await render(
      <EmptyState title="Notes">
        You have {n} notes
      </EmptyState>
    );
    expect(screen.getByText('You have 3 notes')).toBeOnTheScreen();
    await render(
      <EmptyState title="Notes">
        Write <Text>one line</Text> a day.
      </EmptyState>
    );
    expect(screen.getByText('Write one line a day.')).toBeOnTheScreen();
    await render(<EmptyState title="Notes">{0}</EmptyState>);
    expect(screen.getByText('0')).toBeOnTheScreen();
  });
});
