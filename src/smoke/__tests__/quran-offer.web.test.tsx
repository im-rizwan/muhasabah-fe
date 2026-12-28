import '../__testutils__/web-mocks';
import { act, fireEvent, screen } from '@testing-library/react';
import { today } from '@/features/shared/dates';
import { useWaiting } from '@/features/quran/waiting';
import { keep } from '@/ledger/here';
import { indexOf } from '@/quran/places';
import { openWeb, settle, setUp, tearDownWeb, WIDTHS } from '../__testutils__/web';

/** The website has a layout of its own, so what was read has to be offered there too. */
afterEach(async () => {
  await tearDownWeb();
  keep.state.setState({ standing: 'closed' });
  useWaiting.setState({ waiting: [], logged: [], pace: null, open: [] });
});

it.each([WIDTHS.phone, WIDTHS.desktop])('%i wide: the next page offers what was read, and a press on the cross ends it', async (width) => {
  let row: string | null = JSON.stringify({ waiting: [{ id: 'v', day: today(), runs: [{ from: indexOf({ surah: 67, verse: 1 }), to: indexOf({ surah: 67, verse: 12 }) }] }], logged: [], pace: null });
  jest.spyOn(keep, 'beside').mockImplementation(async (_, change) => (row = change(row)));
  await setUp({ server: 'typical' });
  keep.state.setState({ standing: 'open' });
  await openWeb('/worship', width);
  await settle(100);
  expect(screen.getByText('You read Al-Mulk 1 to 12')).toBeTruthy();
  await act(async () => void fireEvent.click(screen.getByLabelText('Don’t log it')));
  await settle();
  expect([screen.queryByText('You read Al-Mulk 1 to 12'), row]).toEqual([null, null]);
}, 60_000);
