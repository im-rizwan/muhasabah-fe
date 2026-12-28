/** Offered on an Android phone and on an iPhone alike. */
export const WAITS = [0, 5, 10].map((n) => ({ value: String(n), label: n ? `${n} seconds` : 'None' }));
export const AGAINS = [5, 10, 30].map((n) => ({ value: String(n), label: `${n} min` }));
