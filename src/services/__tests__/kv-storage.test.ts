import type { KeyValueStorage } from '../kv-storage';

jest.mock('../device-key', () => ({ deviceKey: () => 'a'.repeat(64) }));

function load(mmkv: () => unknown): (id: string) => KeyValueStorage {
  let create!: (id: string) => KeyValueStorage;
  jest.isolateModules(() => {
    jest.doMock('react-native-mmkv', mmkv);
    create = jest.requireActual<typeof import('../kv-storage')>('../kv-storage').createKeyValueStorage;
  });
  return create;
}

beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
afterEach(() => jest.dontMock('react-native-mmkv'));

// N10
it('says when it fell back to memory because MMKV is unavailable', () => {
  const storage = load(() => {
    throw new Error('NitroModules are not supported');
  })('test');
  expect(storage.persistent).toBe(false);
  storage.set('k', 'v');
  expect(storage.getString('k')).toBe('v');
});

it('is persistent when MMKV opens, locked with the phone’s key, and the readable file of before is gone', () => {
  const map = new Map<string, string>();
  const asked: Record<string, unknown>[] = [];
  const deleted: string[] = [];
  const storage = load(() => ({
    existsMMKV: () => true,
    deleteMMKV: (id: string) => deleted.push(id),
    createMMKV: (config: Record<string, unknown>) => {
      asked.push(config);
      return {
        getString: (k: string) => map.get(k),
        set: (k: string, v: string) => map.set(k, v),
        remove: (k: string) => map.delete(k),
      };
    },
  }))('test');
  expect(deleted).toEqual(['test']);
  expect(asked).toEqual([{ id: 'test.locked', encryptionKey: expect.stringMatching(/^[0-9a-f]{32}$/), encryptionType: 'AES-256' }]);
  expect(storage.persistent).toBe(true);
  storage.set('k', 'v');
  expect(map.get('k')).toBe('v');
});
