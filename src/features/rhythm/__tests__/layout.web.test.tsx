import '@/smoke/__testutils__/web-mocks';
import { fireEvent, screen } from '@testing-library/react';
import { useSmokeClock } from '@/smoke/__testutils__/app';
import { openWeb, setUp, tearDownWeb, WIDTHS } from '@/smoke/__testutils__/web';

/** web-build/PLAN.md, B6 (guide 1, Web, Rhythm): the calendar beside its totals from 1200px, one column below. */
beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDownWeb();
  jest.useRealTimers();
});

it.each([1200, WIDTHS.desktop, WIDTHS.wide])('puts the month beside its totals and reports at %ipx', async (width) => {
  await setUp();
  await openWeb('/rhythm', width);
  expect(await screen.findByText('Look closer')).toBeTruthy();
  const columns = screen.getByTestId('rhythm-columns');
  const side = screen.getByTestId('rhythm-side');
  // the range's line and the calendar on the left, the totals and reports on the right
  expect(columns.textContent).toContain('December 2026');
  expect(side.textContent).toContain('Look closer');
  expect(side.textContent).not.toContain('How the shades work');
});

it.each([WIDTHS.phone, WIDTHS.tablet, WIDTHS.laptop, 1199])('keeps one column at %ipx', async (width) => {
  await setUp();
  await openWeb('/rhythm', width);
  expect(await screen.findByText('Look closer')).toBeTruthy();
  expect(screen.queryByTestId('rhythm-columns')).toBeNull();
});

it('puts the week grid beside the week totals on a wide window', async () => {
  await setUp();
  await openWeb('/rhythm', WIDTHS.desktop);
  expect(await screen.findByText('Look closer')).toBeTruthy();
  fireEvent.click(screen.getByText('Week'));
  expect(await screen.findByText('Each area, each day')).toBeTruthy();
  expect(screen.getByTestId('rhythm-side').textContent).toMatch(/This week/);
  expect(screen.getByTestId('rhythm-side').textContent).not.toContain('Each area, each day');
});

it.each([[WIDTHS.phone, false], [WIDTHS.tablet, true], [WIDTHS.desktop, true]] as const)('at %ipx the area chips wrap: %s', async (width, wraps) => {
  await setUp();
  await openWeb('/rhythm', width);
  expect(await screen.findByText('Look closer')).toBeTruthy();
  const chips = screen.getByLabelText('Show one area');
  expect(chips.getAttribute('role') === 'group').toBe(wraps);
});

it('keeps the range line in place, with focus on Earlier, while an earlier month loads', async () => {
  await setUp();
  await openWeb('/rhythm', WIDTHS.desktop);
  expect(await screen.findByText('Look closer')).toBeTruthy();
  const earlier = screen.getByLabelText('Earlier');
  earlier.focus();
  fireEvent.click(earlier);
  expect(await screen.findByText('November 2026')).toBeTruthy();
  // the same button, still focused and still in the left column
  expect(screen.getByLabelText('Earlier')).toBe(earlier);
  expect(document.activeElement).toBe(earlier);
  expect(screen.getByTestId('rhythm-columns').contains(earlier)).toBe(true);
});

it('says where the totals go when the month beside them is quiet', async () => {
  await setUp();
  await openWeb('/rhythm', WIDTHS.desktop);
  expect(await screen.findByText('Look closer')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Earlier'));
  const note = await screen.findByText('Totals and reports for these dates show here once something is logged.');
  expect(screen.getByTestId('rhythm-side').contains(note)).toBe(true);
  expect(screen.queryByText('Look closer')).toBeNull();
});
