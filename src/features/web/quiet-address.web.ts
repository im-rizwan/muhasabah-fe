/**
 * What the address bar shows. The company that hosts the site is asked for
 * this address again when the page is reloaded, with the person's IP address
 * and the time. So the excused days have none of their own: the bar says
 * /plan, and a reload lands there. Which log form was opened, and for which
 * day, isn't in it either. Nor is the verse someone reads or the words they
 * look for in the Quran, which stand after a #: that part is never sent, but
 * the browser would keep it. A reload goes on from where they stopped.
 *
 * Moving around inside the app asks the host for nothing: the router only
 * writes to the browser's history, and that is where it's changed.
 */
export function quiet(address: string): string {
  const at = new URL(address, 'https://app.invalid');
  if (/^\/plan\/excused\/?$/.test(at.pathname)) return '/plan';
  if (/^\/(quran|open)\/(read|search)\/?$/.test(at.pathname)) return at.pathname;
  if (!at.searchParams.has('log') && !at.searchParams.has('day')) return address;
  at.searchParams.delete('log');
  at.searchParams.delete('day');
  return `${at.pathname}${at.search}${at.hash}`;
}

/** Once: the page may be set up twice (Fast Refresh). */
const DONE = Symbol.for('muhasabah.quiet-address');

if (typeof window !== 'undefined' && !(DONE in window.history)) {
  for (const name of ['pushState', 'replaceState'] as const) {
    const write = window.history[name].bind(window.history);
    window.history[name] = (state, title, address) => write(state, title, typeof address === 'string' ? quiet(address) : address);
  }
  Object.defineProperty(window.history, DONE, { value: true });
}
