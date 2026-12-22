import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Linking from 'expo-linking';
import { ThemeProvider } from '@/theme';
import { DeactivatedNotice } from '../sign-in-outcome';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('expo-linking', () => ({ openURL: jest.fn() }));

const openURL = Linking.openURL as jest.Mock;
const ADDRESS = 'help@example.com';

afterEach(() => openURL.mockReset());

it('shows the drawn body and opens a new email from Contact support (screen 32)', async () => {
  openURL.mockResolvedValue(true);
  await render(
    <ThemeProvider>
      <DeactivatedNotice supportEmail={ADDRESS} />
    </ThemeProvider>
  );
  expect(screen.getByText('This account is unavailable')).toBeOnTheScreen();
  expect(screen.getByText(`If you think this is a mistake, write to us at ${ADDRESS} and we’ll help.`)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Contact support' }));
  expect(openURL).toHaveBeenCalledWith(`mailto:${ADDRESS}`);
  expect(screen.queryByText(/No email app opened/)).toBeNull();
});

it('shows the address on its own, copyable line when no email app opens', async () => {
  openURL.mockRejectedValue(new Error('No activity found to handle Intent'));
  await render(
    <ThemeProvider>
      <DeactivatedNotice supportEmail={ADDRESS} />
    </ThemeProvider>
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Contact support' }));
  expect(await screen.findByText(/No email app opened on this device/)).toBeOnTheScreen();
  expect(screen.getByText(ADDRESS).props.selectable).toBe(true);
});

it('shows only the title when no support address is configured', async () => {
  await render(
    <ThemeProvider>
      <DeactivatedNotice supportEmail="" />
    </ThemeProvider>
  );
  expect(screen.getByText('This account is unavailable')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Contact support' })).toBeNull();
});
