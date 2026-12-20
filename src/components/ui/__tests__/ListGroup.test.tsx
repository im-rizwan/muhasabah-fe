import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { ListGroup, ListRow, rowLabel } from '../ListGroup';

// expo-font reaches for expo-asset, which jest can't resolve here; fonts don't matter to these tests.
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

describe('ListRow', () => {
  it('a row that opens something reads its title, subtitle and value, in that order', async () => {
    const onPress = jest.fn();
    await render(
      <ThemeProvider override="light">
        <ListGroup title="Prayer">
          <ListRow icon="clock" title="Prayer times" subtitle="Calculated for Pune" chevron onPress={onPress} />
          <ListRow title="Signed-in devices" value="2" chevron onPress={onPress} />
          <ListRow title="Places you pray" subtitle="5 places" value="New" onPress={onPress} />
          <ListRow title="Delete account" tone="danger" onPress={onPress} />
        </ListGroup>
      </ThemeProvider>
    );
    expect(screen.getByRole('button', { name: 'Prayer times, Calculated for Pune' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Signed-in devices, 2' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Places you pray, 5 places, New' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Prayer times, Calculated for Pune' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a row that only shows something is no button, and its texts are read as they are', async () => {
    await render(
      <ThemeProvider override="dark">
        <ListGroup>
          <ListRow icon="check" title="Muhasabah server" subtitle="Since 9:30" value="Working" />
        </ListGroup>
      </ThemeProvider>
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Muhasabah server')).toBeTruthy();
    expect(screen.getByText('Since 9:30')).toBeTruthy();
    expect(screen.getByText('Working')).toBeTruthy();
  });

  it('leaves out what a row doesn’t have', () => {
    expect(rowLabel('Account')).toBe('Account');
    expect(rowLabel('Account', '', undefined)).toBe('Account');
    expect(rowLabel('Account', 'Email, password and devices')).toBe('Account, Email, password and devices');
  });
});
