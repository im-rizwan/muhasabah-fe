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

/** A file as MMKV keeps one: what is set or removed is written behind the rest, and emptying cuts it to one page that still holds what it held. */
class Pages {
  page = 4_096;
  bytes = '';
  used = 0;
  map = new Map<string, string>();
  private write(text: string): void {
    this.bytes = this.bytes.slice(0, this.used) + text + this.bytes.slice(this.used + text.length);
    this.used += text.length;
  }
  getString = (k: string) => this.map.get(k);
  getAllKeys = () => [...this.map.keys()];
  set = (k: string, v: string) => {
    this.map.set(k, v);
    this.write(`${k}=${v};`);
  };
  remove = (k: string) => {
    this.map.delete(k);
    this.write(`${k}-;`);
  };
  clearAll = () => {
    this.map.clear();
    this.bytes = this.bytes.slice(0, this.page);
    this.used = 0;
  };
}
it.each([4_096, 16_384])('leaves nothing of what it forgets in the file, with pages of %i', (page) => {
  const file = Object.assign(new Pages(), { page });
  const storage = load(() => ({ existsMMKV: () => false, createMMKV: () => file }))('test');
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
