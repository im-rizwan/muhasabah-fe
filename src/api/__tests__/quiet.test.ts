let mockQuiet = true;
let mockSeen = () => {};
jest.mock('../../../modules/pause/iphone', () => ({ apple: null, UsualDay: null, shortcut: { isQuiet: () => mockQuiet, addListener: (_: string, f: () => void) => void (mockSeen = f) } }));
import { mayBeSent, untilSeen } from '../quiet';
import { http, __setAdapterForTests } from '../client';

const sent: string[] = [];
const settle = () => new Promise((r) => setTimeout(r, 20));
beforeEach(() => {
  mockQuiet = true;
  sent.length = 0;
  __setAdapterForTests(async (config) => (sent.push(String(config.url)), { data: { status: 'ok', database: 'connected' }, status: 200, statusText: '', headers: {}, config }) as never);
});

it('sends nothing while an iPhone runs the app only for a pause, and all of it once they are here', async () => {
  const asked = [http.get('/health', { skipAuth: true }), http.get('/health/db', { skipAuth: true })];
  await settle();
  expect(sent).toEqual([]);
  // One more pause: still nobody here
  mockSeen();
  await settle();
  expect(sent).toEqual([]);
  mockQuiet = false;
  mockSeen();
  await Promise.all(asked);
  expect(sent.sort()).toEqual(['/health', '/health/db']);
});

it('waits for nothing when the pause is off', () => {
  mockQuiet = false;
  expect(untilSeen()).toBeUndefined();
});

it('lets an answer on a reminder out, with what waited before it', async () => {
  const waited = http.get('/health', { skipAuth: true });
  await mayBeSent(() => http.get('/health/db', { skipAuth: true }));
  await waited;
  expect(sent.sort()).toEqual(['/health', '/health/db']);
  expect(untilSeen()).toBeInstanceOf(Promise);
});
