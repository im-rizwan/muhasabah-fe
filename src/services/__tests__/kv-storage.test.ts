import type { KeyValueStorage } from '../kv-storage';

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

it('is persistent when MMKV opens', () => {
  const map = new Map<string, string>();
  const storage = load(() => ({
    createMMKV: () => ({
      getString: (k: string) => map.get(k),
      set: (k: string, v: string) => map.set(k, v),
      remove: (k: string) => map.delete(k),
    }),
  }))('test');
  expect(storage.persistent).toBe(true);
  storage.set('k', 'v');
  expect(map.get('k')).toBe('v');
});
