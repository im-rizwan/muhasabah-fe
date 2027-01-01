import type { View } from 'react-native';
import { spentClick } from '@/components/web/spent-click';

it('the click a mouse leaves after a glide is taken out, once, however late; keys and new presses are not', () => {
  const row = document.body.appendChild(document.createElement('div'));
  const tab = row.appendChild(document.createElement('button'));
  const pressed = jest.fn();
  tab.addEventListener('click', pressed);
  const { spent, stop } = spentClick(row as unknown as View);
  const click = (detail = 1) => tab.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
  click();
  expect(pressed).toHaveBeenCalledTimes(1);
  spent();
  click(0);
  expect(pressed).toHaveBeenCalledTimes(2);
  click();
  expect(pressed).toHaveBeenCalledTimes(2);
  click();
  expect(pressed).toHaveBeenCalledTimes(3);
  spent();
  tab.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  click();
  expect(pressed).toHaveBeenCalledTimes(4);
  stop();
});
