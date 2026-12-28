import { render } from '@testing-library/react';
import { act } from 'react';
import { VerseList } from '../ui/VerseList';

jest.mock('../ui/UnitView', () => ({ UnitView: ({ unit }: { unit: { at: number } }) => <span data-at={unit.at} /> }));

// A browser that lays out: each row as tall as `tall` says, one under the other
let tall = (_at: number) => 200;
let tallWindow = 700;
const rowsOf = (el: Element) => Array.from(el.parentElement!.children);
const at = (el: Element) => Number(el.querySelector('[data-at]')?.getAttribute('data-at'));
const isRow = (el: Element) => el.children.length === 1 && el.firstElementChild!.hasAttribute('data-at');
const isInner = (el: Element) => !!el.firstElementChild && isRow(el.firstElementChild);
let resized: () => void;
beforeAll(() => {
  const get = (name: string, f: (this: HTMLElement) => number) => Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: f });
  get('clientHeight', () => tallWindow);
  // A browser never scrolls past the end
  let y = 0;
  const end = (el: HTMLElement) => Math.max(0, Array.from(el.querySelectorAll('[data-at]')).reduce((sum, r) => sum + tall(at(r.parentElement!)), 0) + parseInt((el.querySelector('[data-at]')?.parentElement?.parentElement?.nextElementSibling as HTMLElement | null)?.style.height || '0', 10) - tallWindow);
  get('scrollHeight', function () { return end(this) + tallWindow; });
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', { configurable: true, get(this: HTMLElement) { return (y = Math.min(y, end(this))); }, set(this: HTMLElement, to: number) { y = Math.max(0, Math.min(to, end(this))); } });
  get('offsetHeight', function () { return isRow(this) ? tall(at(this)) : isInner(this) ? Array.from(this.children).reduce((sum, r) => sum + tall(at(r)), 0) : 700; });
  get('offsetTop', function () { return isRow(this) ? rowsOf(this).slice(0, rowsOf(this).indexOf(this)).reduce((sum, r) => sum + tall(at(r)), 0) : 0; });
  global.ResizeObserver = class { constructor(f: () => void) { resized = f; } observe() {} disconnect() {} unobserve() {} } as never;
});

const box = () => document.querySelector<HTMLElement>('[data-testid=verses]')!;
/** The row at the top of the window, and how far past its beginning. */
function top(): [number, number] {
  let y = 0;
  for (const r of Array.from(document.querySelectorAll('[data-at]'), (e) => e.parentElement!)) {
    if (y + tall(at(r)) > box().scrollTop) return [at(r), box().scrollTop - y];
    y += tall(at(r));
  }
  return [-1, 0];
}

it('stays at the verse it opened, whatever is added above it or grows there later', async () => {
  tall = () => 200;
  await act(async () => void render(<VerseList shown={{ mode: 'verses' } as never} start={5000} onSeen={() => undefined} bottomInset={0} />));
  expect(document.querySelectorAll('[data-at="4999"]')).toHaveLength(1);
  expect(top()).toEqual([5000, 0]);
  // The font has come: every verse is a line taller
  tall = (n) => 200 + (n % 3) * 54;
  await act(async () => resized());
  expect(top()).toEqual([5000, 0]);
  // Someone reads on by themselves, and then the window gets narrower
  await act(async () => void box().dispatchEvent(new Event('wheel')));
  box().scrollTop += 330;
  const was = top();
  tall = (n) => 260 + (n % 3) * 54;
  await act(async () => resized());
  expect(top()).toEqual(was);
});

it('the last verse stands at the top too, though the window was small when the page came', async () => {
  tall = () => 150;
  tallWindow = 100;
  await act(async () => void render(<VerseList shown={{ mode: 'verses' } as never} start={6235} onSeen={() => undefined} bottomInset={0} />));
  tallWindow = 771;
  await act(async () => resized());
  await act(async () => resized());
  expect(top()).toEqual([6235, 0]);
});
