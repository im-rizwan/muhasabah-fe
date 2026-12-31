import '@/smoke/__testutils__/web-mocks';
import { fireEvent, render, screen } from '@testing-library/react';
import { Linking } from 'react-native';
import { Config } from '@/constants/config';
import { ThingReminder } from '@/features/own/ui/ThingReminder';
import { tearDownWeb } from '@/smoke/__testutils__/web';
import { ThemeProvider } from '@/theme';
import { PhoneOnly } from '../PhoneOnly';

const show = (page: React.ReactElement) => render(<ThemeProvider>{page}</ThemeProvider>);
afterEach(async () => {
  Config.phoneAppUrl = '';
  await tearDownWeb();
});

it('only says that it’s in the phone app, until there is a place to get it', () => {
  show(<PhoneOnly>The phone app reminds you.</PhoneOnly>);
  expect(screen.getByText('The phone app reminds you.')).toBeTruthy();
  expect(screen.queryByText('Get the phone app')).toBeNull();
});

it.each([undefined, 'Reminders come from the phone app'])('leads to the app once its address is set (title: %s)', (title) => {
  Config.phoneAppUrl = 'https://example.org/app';
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  show(<PhoneOnly title={title}>The phone app reminds you.</PhoneOnly>);
  fireEvent.click(screen.getByText('Get the phone app'));
  expect(open).toHaveBeenCalledWith('https://example.org/app');
});

it('stands on the website under the reminder of a thing of one’s own, which can be set there', () => {
  const reminder = { draft: null, setDraft: jest.fn(), load: jest.fn(), save: jest.fn(), forget: jest.fn() };
  show(<ThingReminder draft={{ when: { days: [] }, perDay: 1 } as never} reminder={reminder} />);
  expect(screen.getByText('Reminders come from the phone app, and not from this website. What you choose here is on your phone too.')).toBeTruthy();
  fireEvent.click(screen.getByRole('switch', { name: 'Remind me on those days' }));
  expect(reminder.setDraft).toHaveBeenCalledWith({ at: ['08:00'], named: false });
});
