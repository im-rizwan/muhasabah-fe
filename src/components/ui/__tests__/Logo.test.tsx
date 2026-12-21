import { render, screen } from '@testing-library/react-native';
import { Logo } from '../Logo';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));

describe('Logo', () => {
  it('reads as one image named Muhasabah, with the name shown from 24px', async () => {
    await render(<Logo size={28} />);
    expect(screen.getByRole('image', { name: 'Muhasabah' })).toBeOnTheScreen();
    expect(screen.getByText('Muhasabah', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('shows the mark alone below 24px and when the name is turned off', async () => {
    const { rerender } = await render(<Logo size={16} />);
    expect(screen.getByRole('image', { name: 'Muhasabah' })).toBeOnTheScreen();
    expect(screen.queryByText('Muhasabah', { includeHiddenElements: true })).toBeNull();
    await rerender(<Logo size={40} wordmark={false} />);
    expect(screen.queryByText('Muhasabah', { includeHiddenElements: true })).toBeNull();
  });
});
