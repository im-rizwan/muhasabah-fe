/**
 * MMKV's files as they are on a phone, bytes included: what is set or removed
 * is written behind the rest, and emptying cuts a file to one page that still
 * holds what it held. A file that has to grow on a phone with no room left
 * refuses, as the library does. Use it as
 * `jest.mock('react-native-mmkv', () => jest.requireActual('@/services/__testutils__/pages').mmkv)`.
 */
export const phone = {
  page: 4_096,
  /** Bytes that files can still grow by. */
  room: Infinity,
  files: new Map<string, Pages>(),
};

export class Pages {
  size = phone.page;
  bytes = '';
  used = 0;
  map = new Map<string, string>();

  private write(text: string): void {
    if (this.used + text.length > this.size) {
      // First without what was written over, and only then with more pages
      const live = [...this.map].map(([k, v]) => `${k}=${v};`).join('');
      let size = this.size;
      while (live.length + text.length > size) size *= 2;
      if (size - this.size > phone.room) throw new Error('Failed to set value for key!');
      phone.room -= size - this.size;
      this.size = size;
      this.bytes = live + this.bytes.slice(live.length);
      this.used = live.length;
    }
    this.bytes = this.bytes.slice(0, this.used) + text + this.bytes.slice(this.used + text.length);
    this.used += text.length;
  }

  getString = (k: string) => this.map.get(k);
  getAllKeys = () => [...this.map.keys()];
  set = (k: string, v: string) => {
    this.write(`${k}=${v};`);
    this.map.set(k, v);
  };
  remove = (k: string) => {
    this.write(`${k}-;`);
    return this.map.delete(k);
  };
  clearAll = () => {
    this.map.clear();
    phone.room += this.size - phone.page;
    this.size = phone.page;
    this.bytes = this.bytes.slice(0, phone.page);
    this.used = 0;
  };
}

export const mmkv = {
  existsMMKV: () => false,
  deleteMMKV: () => true,
  createMMKV: ({ id }: { id: string }) => phone.files.get(id) ?? phone.files.set(id, new Pages()).get(id)!,
};
