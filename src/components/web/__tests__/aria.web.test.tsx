import '@/smoke/__testutils__/web-mocks';
import { fireEvent, render, screen } from '@testing-library/react';
import { Chip } from '@/components/ui/Chip';
import { PrayerLog } from '@/components/ui/PrayerLog';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { MarkButton } from '@/components/ui/Mark';
import { Switch } from '@/components/ui/Switch';
import { ThemeProvider } from '@/theme';

/**
 * web-build/PLAN.md D: an axe sweep of every screen found roles the web can't
 * read (React Native's "togglebutton", radios with no aria-checked when off,
 * lists with no list items). These pin the fixes.
 */
const wrap = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>);

it('makes a chip a button that is pressed or not', () => {
  wrap(
    <>
      <Chip selected>Everything</Chip>
      <Chip selected={false}>Prayer</Chip>
    </>
  );
  expect(screen.getByLabelText('Everything').getAttribute('role')).toBe('button');
  expect(screen.getByLabelText('Everything').getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByLabelText('Prayer').getAttribute('aria-pressed')).toBe('false');
});

it('says whether each radio is checked, off as well as on', () => {
  wrap(
    <SegmentedControl
      label="Period"
      options={[
        { value: 'week', label: 'Week' },
        { value: 'month', label: 'Month' },
      ]}
      value="month"
      onChange={() => {}}
    />
  );
  const [week, month] = screen.getAllByRole('radio');
  expect(week!.getAttribute('aria-checked')).toBe('false');
  expect(month!.getAttribute('aria-checked')).toBe('true');
});

it('gives a list its list items', () => {
  wrap(
    <PrayerLog
      prayers={[
        { name: 'Fajr', arabic: 'الفجر', time: '5:38', status: 'prayed' },
        { name: 'Dhuhr', arabic: 'الظهر', time: '12:33', status: 'open' },
      ]}
    />
  );
  expect(screen.getByRole('list', { name: 'Salah today' }).querySelectorAll(':scope > [role="listitem"]')).toHaveLength(2);
});

it('moves between a group’s radios with the arrow keys, Home and End', () => {
  const chosen: string[] = [];
  const options = [
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
    { value: 'quarter', label: 'Quarter' },
  ];
  wrap(<SegmentedControl label="Period" options={options} value="week" onChange={(v) => chosen.push(v)} />);
  const [week, month, quarter] = screen.getAllByRole('radio');
  week!.focus();
  fireEvent.keyDown(week!, { key: 'ArrowRight' });
  expect(document.activeElement).toBe(month);
  fireEvent.keyDown(month!, { key: 'End' });
  expect(document.activeElement).toBe(quarter);
  fireEvent.keyDown(quarter!, { key: 'ArrowRight' });
  expect(document.activeElement).toBe(week);
  expect(chosen).toEqual(['month', 'quarter']);
});

it('says which section tab is selected, and leaves Alt+arrow to the browser', () => {
  const chosen: string[] = [];
  wrap(
    <SectionTabs
      label="Worship"
      items={[
        { id: 'salah', label: 'Salah' },
        { id: 'quran', label: 'Quran' },
      ]}
      value="salah"
      onChange={(id) => chosen.push(id)}
    />
  );
  const [salah, quran] = screen.getAllByRole('tab');
  expect(salah!.getAttribute('aria-selected')).toBe('true');
  expect(quran!.getAttribute('aria-selected')).toBe('false');
  salah!.focus();
  fireEvent.keyDown(salah!, { key: 'ArrowRight', altKey: true });
  expect(chosen).toEqual([]);
  fireEvent.keyDown(salah!, { key: 'ArrowRight' });
  expect(chosen).toEqual(['quran']);
});

it('ticks a circle and flips a switch with the Space key, once however long it is held', () => {
  const mark = jest.fn();
  const flip = jest.fn();
  wrap(
    <>
      <MarkButton state="open" label="Dhuhr" onPress={mark} />
      <MarkButton state="upcoming" label="Asr" onPress={mark} />
      <Switch label="Reminders" checked={false} onChange={flip} />
    </>
  );
  // fireEvent answers false when the page was kept from scrolling
  expect(fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Dhuhr' }), { key: ' ' })).toBe(false);
  fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Dhuhr' }), { key: ' ', repeat: true });
  expect(mark).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Asr' }), { key: ' ' });
  expect(mark).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(screen.getByRole('switch', { name: 'Reminders' }), { key: ' ' });
  expect(flip).toHaveBeenCalledWith(true);
});
