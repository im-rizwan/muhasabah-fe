import '@/smoke/__testutils__/web-mocks';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { setWindowSize } from '@/smoke/__testutils__/web';
import { ThemeProvider } from '@/theme';
import { Button } from '../Button';
import { Sheet } from '../Sheet';

/** Sheet on the web (web-build/PLAN.md, A3): dialog or bottom sheet, focus, Escape, scrim, close button. */
function Harness({ dismissable = true, onClosed }: { dismissable?: boolean; onClosed?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <ThemeProvider>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)}>
        <Text>Open</Text>
      </Pressable>
      <Sheet
        visible={open}
        title="Log Dhuhr"
        onClose={dismissable ? () => setOpen(false) : undefined}
        onClosed={onClosed}
        actions={
          <>
            <Button variant="primary" onPress={() => setOpen(false)}>
              Save
            </Button>
            <Button onPress={() => setOpen(false)}>Cancel</Button>
          </>
        }
      >
        <Text>Body</Text>
      </Sheet>
    </ThemeProvider>
  );
}

async function frames(ms = 260) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

async function openSheet() {
  const opener = screen.getByRole('button', { name: 'Open' });
  opener.focus();
  fireEvent.click(opener);
  await frames(60);
  return opener;
}

afterEach(() => {
  document.body.style.overflow = '';
});

it('opens as a labelled modal dialog with its title as a heading', async () => {
  setWindowSize(1440);
  render(<Harness />);
  await openSheet();
  const dialog = screen.getByRole('dialog', { name: 'Log Dhuhr' });
  expect(dialog.getAttribute('aria-modal')).toBe('true');
  expect(within(dialog).getByRole('heading', { name: 'Log Dhuhr' })).toBeTruthy();
  expect(within(dialog).getByRole('button', { name: 'Close' })).toBeTruthy();
  expect(dialog.contains(document.activeElement)).toBe(true);
  expect(document.body.style.overflow).toBe('hidden');
});

it('is a centred dialog from tablet width and a bottom sheet on phones', async () => {
  setWindowSize(1024);
  const { unmount } = render(<Harness />);
  await openSheet();
  expect(getComputedStyle(screen.getByTestId('sheet')).borderBottomLeftRadius).not.toBe('0px');
  unmount();
  setWindowSize(390);
  render(<Harness />);
  await openSheet();
  expect(['0px', '']).toContain(getComputedStyle(screen.getByTestId('sheet')).borderBottomLeftRadius);
});

it('closes on Escape, gives focus back and lets the page scroll again', async () => {
  setWindowSize(1440);
  const onClosed = jest.fn();
  render(<Harness onClosed={onClosed} />);
  const opener = await openSheet();
  fireEvent.keyDown(document, { key: 'Escape' });
  await frames();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(onClosed).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(opener);
  expect(document.body.style.overflow).toBe('');
});

it('closes from the close button', async () => {
  setWindowSize(1440);
  render(<Harness />);
  await openSheet();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await frames();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('stays open on Escape when it must be answered, and shows no close button', async () => {
  setWindowSize(1440);
  render(<Harness dismissable={false} />);
  await openSheet();
  fireEvent.keyDown(document, { key: 'Escape' });
  await frames();
  const dialog = screen.getByRole('dialog', { name: 'Log Dhuhr' });
  expect(within(dialog).queryByRole('button', { name: 'Close' })).toBeNull();
});

it('keeps Tab inside the dialog', async () => {
  setWindowSize(1440);
  render(<Harness />);
  await openSheet();
  const dialog = screen.getByRole('dialog', { name: 'Log Dhuhr' });
  within(dialog).getByRole('button', { name: 'Cancel' }).focus();
  fireEvent.keyDown(document, { key: 'Tab' });
  expect(dialog.contains(document.activeElement)).toBe(true);
});

it('closes once per Escape press, and only the sheet on top', async () => {
  setWindowSize(1440);
  const closeBack = jest.fn();
  const closeTop = jest.fn();
  render(
    <ThemeProvider>
      <Sheet visible title="Plan" onClose={closeBack}>
        <Text>Back</Text>
      </Sheet>
      <Sheet visible title="Pick a day" onClose={closeTop}>
        <Text>Top</Text>
      </Sheet>
    </ThemeProvider>
  );
  await frames(60);
  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.keyUp(document, { key: 'Escape' });
  fireEvent.keyDown(document.activeElement ?? document, { key: 'Escape' });
  fireEvent.keyUp(document.activeElement ?? document, { key: 'Escape' });
  expect(closeTop).toHaveBeenCalledTimes(2);
  expect(closeBack).not.toHaveBeenCalled();
});
