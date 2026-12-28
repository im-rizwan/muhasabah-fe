import '../__testutils__/mocks';
import { act, screen, waitFor } from '@testing-library/react-native';
import { openApp, pathname, press, setUp, tearDown } from '../__testutils__/app';
import { PRIVACY } from '@/features/privacy/words';
import { BILAL, CHEERFUL_FACE, HASHR_18, ZUMAR_53 } from '@/features/welcome/sacred';

afterEach(tearDown);

/** The opening pages: what a person sees before they have an account. */
describe('the opening pages', () => {
  const next = async () => press(screen.getByRole('button', { name: 'Continue' }));

  it('go from what muhasabah means to creating an account, one idea a page', async () => {
    await setUp({ account: 'signedOut' });
    await openApp('/welcome');
    expect(await screen.findByRole('header', { name: 'A quiet place to return to yourself' })).toBeTruthy();
    expect(screen.getByText(HASHR_18.text)).toBeTruthy();
    expect(screen.getByLabelText('Page 1 of 6')).toBeTruthy();

    await next();
    expect(screen.getByRole('header', { name: 'Start small, and keep it' })).toBeTruthy();
    expect(screen.getByText(CHEERFUL_FACE.text)).toBeTruthy();
    // The longer story waits behind a link
    expect(screen.queryByText(BILAL.text)).toBeNull();
    await press(screen.getByText('Read what Bilāl kept up'));
    expect(await screen.findByText(BILAL.text)).toBeTruthy();
    await press(screen.getByRole('button', { name: 'Close' }));

    await next();
    const row = screen.getByRole('checkbox', { name: 'Buy the groceries: To do' });
    await press(row);
    expect(screen.getByRole('checkbox', { name: 'Buy the groceries: Done' })).toBeTruthy();

    await next();
    expect(screen.getByText(ZUMAR_53.text)).toBeTruthy();
    expect(screen.getByText('Translator’s note on “Allāh forgives all sins”: For those who repent and correct themselves.')).toBeTruthy();

    await next();
    expect(screen.getByRole('header', { name: 'See how far you’ve come' })).toBeTruthy();

    await next();
    expect(screen.getByRole('header', { name: PRIVACY.title })).toBeTruthy();
    expect(screen.getByText(PRIVACY.promise)).toBeTruthy();
    await press(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(pathname()).toBe('/register'));
  });

  it('can be skipped at once', async () => {
    await setUp({ account: 'signedOut' });
    await openApp('/welcome');
    await press(await screen.findByRole('button', { name: 'Skip' }));
    // Skip lands on the promise, so nobody signs up without having seen it
    expect(screen.getByRole('header', { name: PRIVACY.title })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeTruthy();
    await act(async () => undefined);
  });
});
