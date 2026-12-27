/* Only on the branch lab-code: this tab's clock can be set days ahead. Before anything else reads it. */
const g = globalThis as unknown as { labDays: number };
g.labDays = Number(typeof sessionStorage === 'undefined' ? 0 : sessionStorage.getItem('lab-days')) || 0;
const Real = Date;
const now = () => Real.now() + g.labDays * 86_400_000;
globalThis.Date = new Proxy(Real, {
  construct: (target, args, as) => Reflect.construct(target, args.length ? args : [now()], as),
  apply: () => new Real(now()).toString(),
  get: (target, what) => (what === 'now' ? now : Reflect.get(target, what)),
});

const w = globalThis as unknown as { labSaid: string[] };
w.labSaid = [];
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('error', (e) => w.labSaid.push(`error ${e.message} ${(e.error as Error | null)?.stack?.slice(0, 400)}`));
  window.addEventListener('unhandledrejection', (e) => w.labSaid.push(`rejection ${String((e.reason as Error)?.stack ?? e.reason).slice(0, 400)}`));
  const { error } = console;
  console.error = (...all: unknown[]) => (w.labSaid.push(`console ${all.map(String).join(' ').slice(0, 400)}`), error(...all));
  for (const what of ['pagehide', 'pageshow'] as const) window.addEventListener(what, (e) => w.labSaid.push(`${what} ${e.persisted} ${Math.round(performance.now())}`));
}
