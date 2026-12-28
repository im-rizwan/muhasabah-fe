import { mmkv, phone } from '../__testutils__/pages';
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
afterEach(() => jest.dontMock('react-native-mmkv').resetModules());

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

describe('forgetting', () => {
  const forget = (page = 4_096) => {
    Object.assign(phone, { page, room: Infinity });
    phone.files.clear();
    const storage = load(() => mmkv)('test');
    return { storage, file: phone.files.get('test.locked')! };
  };

  it.each([4_096, 16_384])('leaves nothing of it in the file, with pages of %i', (page) => {
    const { storage, file } = forget(page);
    storage.set('settings.me', 'at Fajr');
    for (let n = 0; n < 900; n++) storage.set(`plan.${n}`, 'my evening walk');
    storage.remove('plan.0');
    expect(file.bytes).toContain('plan.0=my evening walk');
    storage.clear(['settings.me', 'never there']);
    expect(storage.keys()).toEqual(['settings.me']);
    expect(storage.getString('settings.me')).toBe('at Fajr');
    expect(file.bytes).not.toMatch(/plan|walk/);
    storage.clear();
    expect(storage.keys()).toEqual([]);
    expect(file.bytes).not.toMatch(/Fajr/);
  });

  // Security review, 104
  it('forgets on a phone with no room left too, keeps what stays, and takes the old words the next time', () => {
    const { storage, file } = forget();
    storage.set('settings.me', 'at Fajr');
    storage.set('plan', 'my evening walk');
    phone.room = 0;
    expect(() => storage.set('long', 'x'.repeat(9_000))).toThrow();
    storage.clear(['settings.me']);
    expect(storage.keys()).toEqual(['settings.me']);
    expect(storage.getString('settings.me')).toBe('at Fajr');
    storage.clear();
    expect(storage.keys()).toEqual([]);
    expect(file.bytes).toMatch(/walk/);
    phone.room = Infinity;
    storage.clear();
    expect(file.bytes).not.toMatch(/walk|Fajr/);
  });
});
