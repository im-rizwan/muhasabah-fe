import { useState } from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { tearDownWeb } from '@/smoke/__testutils__/web';
import { ThemeProvider } from '@/theme';
import { DragList } from '../DragList';

afterEach(async () => {
  await tearDownWeb();
});

function List({ onOrder }: { onOrder: (keys: string[], moved: string) => void }) {
  const [keys, setKeys] = useState(['FAJR', 'Walk', 'ASR', 'Read']);
  return (
    <ThemeProvider>
      <DragList
        label="The order of your day"
        rows={keys.map((key) => ({ key, name: key === key.toUpperCase() ? null : key, render: () => <Text>{key}</Text> }))}
        onOrder={(next, moved) => {
          setKeys(next);
          onOrder(next, moved);
        }}
        whereIn={(next, key) => `place ${next.indexOf(key) + 1}`}
      />
    </ThemeProvider>
  );
}

/** The grip is a button of its own: the arrows move its row past a prayer or a habit, it is said, and the grip keeps the focus. */
it('goes by the keyboard', async () => {
  const onOrder = jest.fn();
  render(<List onOrder={onOrder} />);
  const grip = () => screen.getByRole('button', { name: 'Move Walk' });
  const drawn = () => screen.getByRole('list').textContent!.replace(/Walk: .*|Walk is .*/, '');
  // The prayers have no grip
  expect(screen.getAllByRole('button')).toHaveLength(2);
  expect(grip().getAttribute('aria-keyshortcuts')).toBe('ArrowUp ArrowDown');
  const key = async (k: string) => {
    fireEvent.keyDown(grip(), { key: k });
    await act(async () => void (await new Promise((r) => setTimeout(r, 40))));
  };
  act(() => grip().focus());
  await key('ArrowDown');
  expect(onOrder).toHaveBeenLastCalledWith(['FAJR', 'ASR', 'Walk', 'Read'], 'Walk');
  expect(drawn()).toBe('FAJRASRWalkRead');
  expect(screen.getByText('Walk: place 3')).toBeTruthy();
  expect(document.activeElement).toBe(grip());
  await key('ArrowUp');
  await key('ArrowUp');
  expect(drawn()).toBe('WalkFAJRASRRead');
  await key('ArrowUp');
  expect(onOrder).toHaveBeenCalledTimes(3);
  expect(screen.getByText('Walk is first already')).toBeTruthy();
  // Enter means nothing here, and other keys are the page's
  fireEvent.keyDown(grip(), { key: 'Enter' });
  expect(fireEvent.keyDown(grip(), { key: 'ArrowRight' })).toBe(true);
  expect(onOrder).toHaveBeenCalledTimes(3);
});
