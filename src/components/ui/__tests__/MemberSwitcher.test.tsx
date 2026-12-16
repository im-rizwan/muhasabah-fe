import { render, screen, userEvent } from '@testing-library/react-native';
import { MemberSwitcher, type Member } from '../MemberSwitcher';

jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn() } }));

const family: Member[] = [
  { id: 'me', name: 'Āishah Rahman', role: 'You' },
  { id: 'y', name: 'Yusuf', role: 'Age 9', tone: 'dawn' },
  { id: 'm', name: 'Maryam', tone: 'neutral' },
];

describe('MemberSwitcher', () => {
  it('is a named radio group with the first person chosen by default', async () => {
    await render(<MemberSwitcher members={family} />);
    expect(screen.getByLabelText('Whose space')).toHaveProp('accessibilityRole', 'radiogroup');
    expect(screen.getByRole('radio', { name: 'Āishah Rahman, You' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Yusuf, Age 9' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Maryam' })).not.toBeChecked();
  });

  it('switches when uncontrolled and reports the choice', async () => {
    const onChange = jest.fn();
    await render(<MemberSwitcher members={family} defaultValue="y" onChange={onChange} label="Family" />);
    expect(screen.getByLabelText('Family')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Yusuf, Age 9' })).toBeChecked();
    await userEvent.press(screen.getByRole('radio', { name: 'Maryam' }));
    expect(onChange).toHaveBeenCalledWith('m');
    expect(screen.getByRole('radio', { name: 'Maryam' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Yusuf, Age 9' })).not.toBeChecked();
  });

  it('follows value when controlled', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(<MemberSwitcher members={family} value="me" onChange={onChange} />);
    await userEvent.press(screen.getByRole('radio', { name: 'Yusuf, Age 9' }));
    expect(onChange).toHaveBeenCalledWith('y');
    expect(screen.getByRole('radio', { name: 'Āishah Rahman, You' })).toBeChecked();
    await rerender(<MemberSwitcher members={family} value="y" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'Yusuf, Age 9' })).toBeChecked();
  });

  it('does nothing when the open space is chosen again', async () => {
    const onChange = jest.fn();
    await render(<MemberSwitcher members={family} onChange={onChange} />);
    await userEvent.press(screen.getByRole('radio', { name: 'Āishah Rahman, You' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows initials and names, with avatars hidden from assistive tech', async () => {
    await render(<MemberSwitcher members={family} />);
    expect(screen.getByText('ĀR', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByRole('image')).toBeNull();
    expect(screen.getByText('Age 9')).toBeOnTheScreen();
  });

  it('renders an empty group', async () => {
    await render(<MemberSwitcher members={[]} />);
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('shows no one chosen when a controlled parent clears the value', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(<MemberSwitcher members={family} value="y" onChange={onChange} />);
    await userEvent.press(screen.getByRole('radio', { name: 'Maryam' }));
    expect(onChange).toHaveBeenCalledWith('m');
    await rerender(<MemberSwitcher members={family} value={undefined} onChange={onChange} />);
    screen.getAllByRole('radio').forEach((r) => expect(r).not.toBeChecked());
  });

  it('chooses the first member once members arrive after the first render', async () => {
    const { rerender } = await render(<MemberSwitcher members={[]} />);
    await rerender(<MemberSwitcher members={family} />);
    expect(screen.getByRole('radio', { name: 'Āishah Rahman, You' })).toBeChecked();
  });

  it('keeps a chosen member when the list is refreshed, and falls back if they leave it', async () => {
    const { rerender } = await render(<MemberSwitcher members={family} />);
    await userEvent.press(screen.getByRole('radio', { name: 'Maryam' }));
    await rerender(<MemberSwitcher members={family.map((m) => ({ ...m }))} />);
    expect(screen.getByRole('radio', { name: 'Maryam' })).toBeChecked();
    await rerender(<MemberSwitcher members={family.slice(0, 2)} />);
    expect(screen.getByRole('radio', { name: 'Āishah Rahman, You' })).toBeChecked();
  });
});
