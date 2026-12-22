import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { shiftDay, today, weekStart } from '../dates';
import { DiaryList } from '../DiaryList';

jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
afterEach(() => jest.useRealTimers());

it('marks a day once, and says it with every row', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 16, 12), doNotFake: ['setTimeout', 'setImmediate', 'queueMicrotask', 'nextTick'] });
  const t = today();
  const onPress = jest.fn();
  await render(
    <ThemeProvider override="light">
      <DiaryList
        groups={[
          { day: t, items: ['Sleep', 'Walking'] },
          { day: weekStart(t), items: ['Honey'] },
          { day: shiftDay(weekStart(t), -1), items: ['Dates'] },
        ]}
        row={(name) => ({ key: name, title: name, subtitle: 'words', onPress: () => onPress(name) })}
      />
    </ThemeProvider>
  );
  expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(['This week', 'Earlier in December']);
  expect(screen.getAllByText('16')).toHaveLength(1);
  expect(screen.getByText('14')).toBeTruthy();
  // Its second row has no day beside it, and still says which day it was
  await fireEvent.press(screen.getByRole('button', { name: 'Walking, words, Today, Wednesday 16 December' }));
  expect(onPress).toHaveBeenCalledWith('Walking');
  expect(screen.getByRole('button', { name: /^Dates, words, .*13 December/ })).toBeTruthy();
});
