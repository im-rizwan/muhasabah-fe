import { readFileSync } from 'fs';
import { join } from 'path';
import { http, __setAdapterForTests } from '../client';
import { mayBeSent, untilSeen } from '../quiet';

let mockQuiet = true;
jest.mock('../../../modules/pause/iphone', () => ({ apple: null, UsualDay: null, shortcut: { isQuiet: () => mockQuiet, addListener: jest.fn() } }));
const { shortcut } = jest.requireMock<{ shortcut: { addListener: jest.Mock } }>('../../../modules/pause/iphone');
const seen = () => shortcut.addListener.mock.calls[0][1]();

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
  seen();
  await settle();
  expect(sent).toEqual([]);
  mockQuiet = false;
  seen();
  await Promise.all(asked);
  expect(sent.sort()).toEqual(['/health', '/health/db']);
});

it('never asks whether the pause is on: the automation stays when it is switched off, and when they sign out', () => {
  const ios = join(__dirname, '../../../modules/pause/ios');
  const presence = readFileSync(join(ios, 'Shortcut/PausePresence.swift'), 'utf8');
  expect(presence).toContain('var isQuiet: Bool { lock.withLock { presence.isQuiet(Date()) } }');
  expect(presence).not.toMatch(/ShortcutShelf|ShortcutRules|plan\b/);
  expect(readFileSync(join(ios, 'PauseModule.swift'), 'utf8')).toContain('Function("isQuiet") { () -> Bool in PausePresence.shared.isQuiet }');
});

it('waits for nothing once they are here', () => {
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
