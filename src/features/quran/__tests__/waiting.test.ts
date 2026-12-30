import { today } from '@/features/shared/dates';
import { keep } from '@/ledger/here';
import { offerOf, useWaiting, waiting } from '../waiting';
import { Visit } from '../visit';

/** Two people take turns on one phone, and the entries of the first stay on it, locked (security review, 125). */
let row: string | null;
let slow: Promise<void> | null;
beforeEach(() => {
  row = null;
  slow = null;
  jest.spyOn(keep, 'beside').mockImplementation(async (_, change) => {
    if (keep.state.getState().standing !== 'open') return null;
    row = change(row);
    const now = row;
    await slow;
    return now;
  });
  keep.state.setState({ standing: 'open' });
});
afterEach(() => keep.state.setState({ standing: 'closed' }));

const read = (from: number, to: number) => {
  const visit = new Visit();
  visit.begin();
  visit.reading.adopt([{ from, to }]);
  return visit;
};
const words = () => offerOf(useWaiting.getState())?.runs ?? null;

it('what someone read goes from memory when their entries close, and is there again when they are back', async () => {
  const visit = read(10, 14);
  visit.end();
  await waiting.load();
  expect(words()).toEqual([{ from: 10, to: 14 }]);
  keep.state.setState({ standing: 'closed' });
  expect(useWaiting.getState()).toMatchObject({ waiting: [], pace: null, open: [] });
  keep.state.setState({ standing: 'open' });
  expect(words()).toBeNull();
  await waiting.load();
  expect(words()).toEqual([{ from: 10, to: 14 }]);
});

it('a reader that is still open then writes nothing down for whoever comes next', async () => {
  const visit = read(10, 14);
  keep.state.setState({ standing: 'closed' });
  visit.end();
  keep.state.setState({ standing: 'open' });
  expect([words(), row]).toEqual([null, null]);
  // Nor does an answer given that late touch theirs
  await waiting.hold(visit['id'], today(), [{ from: 20, to: 21 }]);
  visit.settle();
  expect(row).toContain('20');
});

it('an answer that was still on its way comes too late', async () => {
  let arrive!: () => void;
  slow = new Promise((resolve) => (arrive = resolve));
  const [held, loaded] = [waiting.hold('v', today(), [{ from: 10, to: 14 }]), waiting.load()];
  keep.state.setState({ standing: 'closed' });
  keep.state.setState({ standing: 'open' });
  arrive();
  await Promise.all([held, loaded]);
  expect(words()).toBeNull();
});
