import { LOCKED, PRIVACY, SEEN, WEB_IS_WEAKER } from '../words';

const all = [...Object.values(PRIVACY), ...[...LOCKED, ...SEEN].flatMap((row) => [row.title, row.subtitle]), WEB_IS_WEAKER].join('\n');

/** The promise stays inside what the security review lets the app say (STAGE-13.md, "What may be said" and "Never"). */
describe('the words about privacy', () => {
  it('never claim more than is true', () => {
    // Waits for the review's own light, the privacy page and the live check
    expect(all).not.toMatch(/end.to.end|encrypt/i);
    expect(all).not.toMatch(/audit|independent|verified|unbreakable|guarantee|impossible|100 ?%/i);
    expect(all).not.toMatch(/know nothing|anonymous|nobody can see (that )?you/i);
    // No copy of the key is with Apple or Google
    expect(all).not.toMatch(/icloud|google|apple/i);
  });

  it('name what we do see, the email address first', () => {
    expect(SEEN[0].title).toBe('Your email address');
    expect(SEEN.map((row) => row.title)).toContain('When your devices connect');
  });
});
