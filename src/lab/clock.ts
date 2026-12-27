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
