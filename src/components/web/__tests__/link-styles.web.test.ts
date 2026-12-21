import fs from 'fs';
import path from 'path';

/**
 * expo-router's `<Link asChild>` merges its child's style by spreading it, so
 * a style array or a style function on that child reaches the browser as
 * `{0: …, 1: …}` and the page crashes ("Failed to set an indexed property on
 * CSSStyleDeclaration"). jsdom doesn't crash, so this reads the source: the
 * child of every `asChild` link passes one flat style object.
 */
const SRC = path.resolve(__dirname, '../../..');

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name.startsWith('__') ? [] : files(full);
    return /\.tsx$/.test(e.name) ? [full] : [];
  });
}

it('gives every asChild link child a flat style', () => {
  const bad: string[] = [];
  for (const file of files(SRC)) {
    const text = fs.readFileSync(file, 'utf8');
    let at = text.indexOf('asChild');
    while (at !== -1) {
      // The child element's opening tag follows the Link's
      const child = text.slice(at, at + 1500).split(/<\/Link>/)[0] ?? '';
      const style = /\bstyle=\{(?!StyleSheet\.flatten\()(\[|\(|\s*\(\s*\{)/.exec(child.slice(child.indexOf('>') + 1, child.indexOf('>') + 1 + child.slice(child.indexOf('>') + 1).search(/>\s*\n/)));
      if (style) bad.push(`${path.relative(SRC, file)}:${text.slice(0, at).split('\n').length}`);
      at = text.indexOf('asChild', at + 7);
    }
  }
  expect(bad).toEqual([]);
});
