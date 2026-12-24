/**
 * Whether two words of the person's own count the same thing: "glases" put right
 * to "glasses", "cup" to "cups", "Pages" to "pages". Another word altogether
 * ("bottles") counts something else, and doesn't add up with it.
 */
export function sameWord(a: string | undefined, b: string | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const [x, y] = [a, b].map((w) => w.trim().toLocaleLowerCase().normalize('NFC')) as [string, string];
  const longest = Math.max(x.length, y.length);
  return longest >= 4 && changes(x, y) <= (longest >= 8 ? 2 : 1);
}

/** How many letters have to be added, taken away or replaced to make one of the other. */
function changes(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length]!;
}
