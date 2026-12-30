import { act, fireEvent, render, screen } from '@testing-library/react';
import { tearDownWeb } from '@/smoke/__testutils__/web';
import { ThemeProvider } from '@/theme';
import { DaySlide } from '../DaySlide';
import type { SlidePiece } from '../day-slide';

afterEach(async () => {
  await tearDownWeb();
});

const PIECES: SlidePiece[] = ['Fajr', 'Quran', 'Walk'].map((name) => ({ id: name, name, prayer: name === 'Fajr', state: 'open', amount: 0, words: 'Not yet', action: `Do ${name}`, options: `Options for ${name}`, stops: [{ part: 0, words: '' }, { part: 1, words: '' }], at: 0, paints: true, moves: false }));

/** On the web it is a slider with keys: the arrows go along the day, Enter opens what it's on, as a tap on it does; so does its name over the bar, the next stop. */
it('goes by the keyboard', async () => {
  // jsdom lays nothing out: every element is as wide as the bar
  window.ResizeObserver = class { constructor(private seen: (e: { target: Element }[]) => void) {} observe(target: Element) { this.seen([{ target }]); } unobserve() {} disconnect() {} } as never;
  jest.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(320);
  const onPress = jest.fn();
  const onOpen = jest.fn();
  render(
    <ThemeProvider>
      <DaySlide pieces={PIECES} onPress={onPress} onOpen={onOpen} onFill={jest.fn()} onSeveral={jest.fn()} onMove={jest.fn()} next={null} count={{ number: 3, words: 'left' }} whole={{ title: '', words: '' }} />
    </ThemeProvider>
  );
  const slider = await screen.findByRole('slider', { name: 'Your day' });
  const key = (k: string) => act(() => void (fireEvent.keyDown(slider, { key: k }), fireEvent.keyUp(slider, { key: k })));
  expect(slider.getAttribute('tabindex')).toBe('0');
  expect([slider.getAttribute('aria-valuenow'), slider.getAttribute('aria-valuemax'), slider.getAttribute('aria-valuetext')]).toEqual(['1', '3', 'Fajr, Not yet. 3 left']);
  key('ArrowRight');
  expect(slider.getAttribute('aria-valuetext')).toBe('Quran, Not yet. 3 left');
  key('End');
  key('ArrowRight');
  expect(slider.getAttribute('aria-valuenow')).toBe('3');
  key('ArrowLeft');
  key('Enter');
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'Quran' }));
  // The keys are not a tap in the middle of the bar as well
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(slider.getAttribute('aria-valuenow')).toBe('2');
  key(' ');
  expect(onOpen).toHaveBeenCalledTimes(2);
  expect(onPress).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Options for Quran' }).getAttribute('tabindex')).toBe('0');
  key('Home');
  expect(slider.getAttribute('aria-valuenow')).toBe('1');
});
