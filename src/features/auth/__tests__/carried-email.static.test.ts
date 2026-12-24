import fs from 'fs';
import path from 'path';

/** A browser keeps the addresses of pages, and asks the web host for them at a reload: nobody's email may be in one. */
it('no page is opened with an email in its address', () => {
  const root = path.resolve(__dirname, '../../..');
  const found: string[] = [];
  let read = 0;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const at = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(at);
      else if (/\.tsx?$/.test(at) && !/__test/.test(at)) {
        read += 1;
        if (/params:\s*\{[^}]*email|[?&]email=|LocalSearchParams<\{[^}]*email/i.test(fs.readFileSync(at, 'utf8'))) found.push(path.relative(root, at));
      }
    }
  };
  walk(root);
  expect(read).toBeGreaterThan(200);
  expect(found).toEqual([]);
});
