import type { User } from '@/api/types';
import { useAuthStore } from '@/store/auth';
import { __resetDeviceCopiesForTests, readAndKeep, savedCopy } from '../deviceCopy';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const signedInAs = (id: string | null) => useAuthStore.setState({ user: id ? ({ id } as User) : null });

beforeEach(() => __resetDeviceCopiesForTests());
afterEach(() => signedInAs(null));

it('keeps a list under the account that read it, for that account only', async () => {
  signedInAs('u1');
  await readAndKeep('dhikr-types', 'account', async () => ['mine']);
  expect(savedCopy('dhikr-types', 'account')).toEqual(['mine']);
  signedInAs('u2');
  expect(savedCopy('dhikr-types', 'account')).toBeUndefined();
});

it('doesn’t keep an answer that lands after another account has signed in (review-m3b note 5)', async () => {
  signedInAs('u1');
  let answer: (value: string[]) => void = () => undefined;
  const reading = readAndKeep('dhikr-types', 'account', () => new Promise<string[]>((resolve) => (answer = resolve)));
  // The first account signs out, and another signs in, before the slow answer comes
  signedInAs(null);
  signedInAs('u2');
  answer(['first account’s list']);
  // The screen that asked still gets its answer; it just isn't kept for anyone
  await expect(reading).resolves.toEqual(['first account’s list']);
  expect(savedCopy('dhikr-types', 'account')).toBeUndefined();
  signedInAs('u1');
  expect(savedCopy('dhikr-types', 'account')).toBeUndefined();
});

it('keeps reference data whoever is signed in', async () => {
  signedInAs('u1');
  let answer: (value: string[]) => void = () => undefined;
  const reading = readAndKeep('surahs', 'everyone', () => new Promise<string[]>((resolve) => (answer = resolve)));
  signedInAs('u2');
  answer(['Al-Fatihah']);
  await reading;
  expect(savedCopy('surahs', 'everyone')).toEqual(['Al-Fatihah']);
});
