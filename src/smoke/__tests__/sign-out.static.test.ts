import fs from 'fs';
import path from 'path';

/**
 * Signing out makes a device forget the key. If the person has no recovery
 * code and no other device, nobody can open their entries again. So whatever a
 * person can press to sign out goes through SignOutSheet, which says that
 * first. Anything else that signs out is listed here, with why it may.
 */
const MAY: Record<string, string> = {
  'features/key/SignOutSheet.tsx': 'the question itself',
  'app/unlock.tsx': 'a device that doesn’t have the key: it asks when something wasn’t sent, or when the key is here already',
  'features/web/session-sync.web.ts': 'another tab signed out: this one only follows, and what is left stays',
  'store/auth.ts': 'signing in again was left: the key stays on the device',
};
const root = path.resolve(__dirname, '../..');

it('nothing signs out without the question about the code', () => {
  const found = new Set<string>();
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const at = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(at);
      else if (/\.tsx?$/.test(at) && !/__test|web-demo/.test(at) && /\.signOut\(|logoutAll\(\)|keep\.leave\(/.test(fs.readFileSync(at, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''))) found.add(path.relative(root, at));
    }
  };
  walk(root);
  expect([...found].sort()).toEqual(Object.keys(MAY).sort());
  // The two that don't ask leave the key where it is
  expect(fs.readFileSync(path.join(root, 'features/web/session-sync.web.ts'), 'utf8')).toMatch(/signOut\(\{ local: true, keepEntries: true \}\)/);
  expect([...fs.readFileSync(path.join(root, 'store/auth.ts'), 'utf8').matchAll(/\.signOut\((.*)\)/g)].map((m) => m[1])).toEqual(['{ local: true, keepEntries: true }']);
});
